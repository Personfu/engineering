"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { CatalogItem, disciplineColors, disciplineNames, itemDiscipline } from "@/data/catalog";

type Props = {
  items: CatalogItem[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onPerformance?: (fps: number) => void;
  reducedMotion?: boolean;
};

const DISCIPLINES = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "CYBER"] as const;
const centers = Object.fromEntries(DISCIPLINES.map((key, index) => {
  const theta = index * (Math.PI * 2 / DISCIPLINES.length) - Math.PI / 2;
  const radius = key === "CYBER" ? 10 : 7.5;
  return [key, new THREE.Vector3(Math.cos(theta) * radius, Math.sin(theta) * radius * .72, Math.sin(theta * 2) * 1.5)];
})) as Record<string, THREE.Vector3>;

function seeded(value: string): number {
  let n = 2166136261;
  for (const letter of value) n = Math.imul(n ^ letter.charCodeAt(0), 16777619);
  return (n >>> 0) / 4294967295;
}

function position(item: CatalogItem): THREE.Vector3 {
  const center = centers[itemDiscipline(item)] ?? new THREE.Vector3();
  const angle = seeded(`${item.id}:angle`) * Math.PI * 2;
  const r = 0.8 + Math.sqrt(seeded(`${item.id}:radius`)) * (itemDiscipline(item) === "CYBER" ? 3.3 : 2.15);
  return center.clone().add(new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r * .68, (seeded(`${item.id}:z`) - .5) * 2.8));
}

function NodeCluster({ discipline, items, selectedId, onSelect }: { discipline: string; items: CatalogItem[]; selectedId?: string; onSelect: (id: string) => void }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const positions = useMemo(() => items.map(position), [items]);
  const color = new THREE.Color(disciplineColors[discipline] ?? "#c2d6db");
  useEffect(() => {
    if (!mesh.current) return;
    const object = new THREE.Object3D();
    items.forEach((item, index) => {
      object.position.copy(positions[index]);
      object.scale.setScalar(item.id === selectedId ? .23 : .12);
      object.updateMatrix();
      mesh.current?.setMatrixAt(index, object.matrix);
      mesh.current?.setColorAt(index, item.id === selectedId ? new THREE.Color("#fff1c2") : color);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [items, positions, selectedId, color]);

  function pick(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    const item = items[event.instanceId ?? -1];
    if (item) onSelect(item.id);
  }
  return <instancedMesh ref={mesh} args={[undefined, undefined, items.length]} onClick={pick} onPointerOver={() => { document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = "auto"; }}>
    <icosahedronGeometry args={[1, 1]} />
    <meshStandardMaterial color="#fff" emissive={color} emissiveIntensity={1.9} metalness={.2} roughness={.48} toneMapped={false} />
  </instancedMesh>;
}

function MembershipLines({ items }: { items: CatalogItem[] }) {
  const geometry = useMemo(() => {
    const xyz: number[] = [];
    for (const item of items) {
      const origin = centers[itemDiscipline(item)];
      if (!origin) continue;
      const destination = position(item);
      xyz.push(origin.x, origin.y, origin.z, destination.x, destination.y, destination.z);
    }
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
    return buffer;
  }, [items]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <lineSegments geometry={geometry}><lineBasicMaterial color="#3d7991" transparent opacity={.23} depthWrite={false} /></lineSegments>;
}

function DepthField() {
  const geometry = useMemo(() => {
    const vertices = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const a = seeded(`field-a-${i}`) * Math.PI * 2;
      const r = 5 + seeded(`field-r-${i}`) * 32;
      vertices[i * 3] = Math.cos(a) * r;
      vertices[i * 3 + 1] = Math.sin(a) * r;
      vertices[i * 3 + 2] = (seeded(`field-z-${i}`) - .5) * 25;
    }
    const output = new THREE.BufferGeometry();
    output.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
    return output;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying float vDepth; void main(){ vec4 p=modelViewMatrix*vec4(position,1.0); vDepth=clamp((-p.z)/50.0,0.0,1.0); gl_PointSize=2.8*(1.0-vDepth*.65); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `varying float vDepth; void main(){ float d=length(gl_PointCoord-vec2(.5)); float a=smoothstep(.5,.1,d)*(1.0-vDepth)*.42; gl_FragColor=vec4(.36,.74,.91,a); }`,
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  return <points geometry={geometry} material={material} />;
}

function CameraFlight({ selectedId, items, onPerformance, reducedMotion }: Pick<Props, "selectedId" | "items" | "onPerformance" | "reducedMotion">) {
  const { camera } = useThree();
  const frames = useRef({ elapsed: 0, count: 0 });
  const selected = items.find((item) => item.id === selectedId);
  const target = selected ? position(selected) : new THREE.Vector3(0, 0, 0);
  useFrame((_, delta) => {
    if (!reducedMotion) {
      const desired = target.clone().add(new THREE.Vector3(0, 0, selected ? 8.8 : 25));
      camera.position.lerp(desired, 1 - Math.exp(-delta * 2));
      camera.lookAt(target);
    }
    frames.current.elapsed += delta;
    frames.current.count += 1;
    if (frames.current.elapsed >= 1.5) {
      onPerformance?.(Math.round(frames.current.count / frames.current.elapsed));
      frames.current = { elapsed: 0, count: 0 };
    }
  });
  return null;
}

function Scene(props: Props) {
  const groups = useMemo(() => DISCIPLINES.map((discipline) => ({ discipline, items: props.items.filter((item) => itemDiscipline(item) === discipline) })), [props.items]);
  return <>
    <color attach="background" args={["#07101d"]} />
    <fogExp2 attach="fog" args={["#07101d", .025]} />
    <ambientLight intensity={.75} />
    <pointLight position={[6, 12, 18]} intensity={35} color="#8fceee" />
    <DepthField />
    <MembershipLines items={props.items} />
    {groups.map(({ discipline, items }) => <NodeCluster key={discipline} discipline={discipline} items={items} selectedId={props.selectedId} onSelect={props.onSelect} />)}
    <CameraFlight {...props} />
    <OrbitControls enableDamping dampingFactor={.08} minDistance={4} maxDistance={55} enablePan />
  </>;
}

export default function AtlasCanvas(props: Props) {
  return <div className="canvas-wrap" aria-label="Interactive three-dimensional catalog of engineering investigations and missions">
    <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0, 25], fov: 48, near: .1, far: 120 }} gl={{ antialias: true, powerPreference: "high-performance" }}>
      <Scene {...props} />
    </Canvas>
    <div className="cluster-legend" aria-label="Discipline cluster hotspots">{DISCIPLINES.map((discipline) => {
      const group = props.items.filter((item) => itemDiscipline(item) === discipline);
      return group.length > 0 && <button key={discipline} onClick={() => props.onSelect(group[0].id)} style={{ "--cluster": disciplineColors[discipline] } as React.CSSProperties} aria-label={`Explore ${disciplineNames[discipline]}`}><span>{discipline}</span><strong>{group.length}</strong></button>;
    })}</div>
  </div>;
}
