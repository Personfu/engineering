"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, ThreeEvent, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import assetManifest from "@/data/wright-flyer-assets.json";

const ROOT = "/models/wright-flyer/";
const PARTS = ["engine", "filler", "wings"] as const;
type Part = typeof PARTS[number];
type CameraMode = "perspective" | "orthographic";
type Quality = "thumb" | "low";

function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
      material.dispose();
    });
  });
}

function useSmithsonianModels(assembly: boolean, quality: Quality) {
  const { gl } = useThree();
  const [models, setModels] = useState<{ name: string; object: THREE.Object3D }[]>([]);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    const draco = new DRACOLoader();
    draco.setDecoderPath("/decoders/draco/");
    const ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath("/decoders/basis/");
    ktx2.detectSupport(gl);
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    loader.setKTX2Loader(ktx2);
    const filenames = assembly ? PARTS.map((part) => ({ name: part, url: `${ROOT}${part}-${quality}.glb` })) : [{ name: "Wright Flyer scan", url: `${ROOT}flyer-draco.glb` }];
    setLoading(true);
    setError(undefined);
    Promise.all(filenames.map(async ({ name, url }) => ({ name, object: (await loader.loadAsync(url)).scene })))
      .then((loaded) => {
        if (cancelled) loaded.forEach(({ object }) => disposeObject(object));
        else { setModels(loaded); setLoading(false); }
      })
      .catch((cause: unknown) => { if (!cancelled) { setError(cause instanceof Error ? cause.message : "Unable to load the model"); setLoading(false); } })
      .finally(() => { draco.dispose(); ktx2.dispose(); });
    return () => { cancelled = true; };
  }, [assembly, quality, gl]);
  useEffect(() => () => models.forEach(({ object }) => disposeObject(object)), [models]);
  return { models, error, loading };
}

function Assembly({ assembly, quality, explode, wireframe, clipping, selectedMesh, onSelectMesh, onStatus, onAnnotation }: {
  assembly: boolean; quality: Quality; explode: number; wireframe: boolean; clipping: number; selectedMesh?: string; onSelectMesh: (name: string) => void; onStatus: (status: string) => void; onAnnotation: (id: string) => void;
}) {
  const { gl } = useThree();
  const { models, error, loading } = useSmithsonianModels(assembly, quality);
  const root = useRef<THREE.Group>(null);
  const [shape, setShape] = useState({ scale: 1, center: new THREE.Vector3() });
  useEffect(() => { onStatus(error ? `Model unavailable: ${error}` : loading ? "Loading Smithsonian scan…" : ""); }, [error, loading, onStatus]);
  useEffect(() => { gl.localClippingEnabled = true; }, [gl]);
  useEffect(() => {
    if (!root.current || models.length === 0) return;
    root.current.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    models.forEach(({ object }) => box.expandByObject(object));
    const worldSize = new THREE.Vector3();
    const worldCenter = new THREE.Vector3();
    const worldScale = new THREE.Vector3();
    box.getSize(worldSize); box.getCenter(worldCenter);
    root.current.getWorldScale(worldScale);
    const center = root.current.worldToLocal(worldCenter.clone());
    const currentScale = Math.max(worldScale.x, 1e-9);
    const largestLocalExtent = Math.max(worldSize.x, worldSize.y, worldSize.z) / currentScale;
    setShape({ scale: largestLocalExtent > 0 ? 6 / largestLocalExtent : 1, center });
  }, [models]);
  useEffect(() => {
    const plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), clipping);
    models.forEach(({ object }) => object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => {
        material.wireframe = wireframe;
        material.clippingPlanes = clipping < 3.5 ? [plane] : [];
        material.clipShadows = true;
        material.needsUpdate = true;
        material.transparent = Boolean(selectedMesh);
        material.opacity = selectedMesh && child.name !== selectedMesh ? .48 : 1;
      });
    }));
  }, [models, wireframe, clipping, selectedMesh]);
  function onClick(event: ThreeEvent<MouseEvent>, part: string) {
    event.stopPropagation();
    onSelectMesh(event.object.name || part);
  }
  if (error || loading) return null;
  return <group ref={root} scale={shape.scale} position={shape.center.clone().multiplyScalar(-shape.scale)}>
    {models.map(({ name, object }, index) => <primitive key={name} object={object} position={assembly ? [(index - 1) * explode * 250, 0, 0] : [0, 0, 0]} onClick={(event: ThreeEvent<MouseEvent>) => onClick(event, name)} />)}
    {assembly && assetManifest.annotations.map((annotation) => {
      const partIndex = PARTS.indexOf(annotation.component as Part);
      const point = annotation.positionCm as [number, number, number];
      return <mesh key={annotation.id} position={[point[0] + (partIndex - 1) * explode * 250, point[1], point[2]]} onClick={(event: ThreeEvent<MouseEvent>) => { event.stopPropagation(); onAnnotation(annotation.id); }}>
        <sphereGeometry args={[10, 12, 8]} /><meshStandardMaterial color="#ffd39a" emissive="#f3a350" emissiveIntensity={1.3} depthTest={false} />
      </mesh>;
    })}
  </group>;
}

function ModelScene(props: Parameters<typeof Assembly>[0] & { cameraMode: CameraMode }) {
  const cameraProps = props.cameraMode === "orthographic" ? { orthographic: true, camera: { position: [5, 3.5, 8] as [number, number, number], zoom: 70, near: .1, far: 200 } } : { camera: { position: [5, 3.5, 8] as [number, number, number], fov: 42, near: .1, far: 200 } };
  return <Canvas key={props.cameraMode} {...cameraProps} dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: "high-performance" }}>
    <color attach="background" args={["#0a1723"]} />
    <ambientLight intensity={.8} />
    <directionalLight position={[8, 10, 12]} intensity={1.3} />
    <directionalLight position={[-8, -3, -5]} intensity={.5} color="#6db6ce" />
    <gridHelper args={[16, 16, "#456476", "#1c3546"]} position={[0, -2.7, 0]} />
    <Suspense fallback={null}><Assembly {...props} /></Suspense>
    <OrbitControls makeDefault enableDamping minDistance={2} maxDistance={30} />
  </Canvas>;
}

export default function ModelInspector() {
  const [assembly, setAssembly] = useState(false);
  const [quality, setQuality] = useState<Quality>("thumb");
  const [cameraMode, setCameraMode] = useState<CameraMode>("perspective");
  const [explode, setExplode] = useState(0);
  const [clipping, setClipping] = useState(4);
  const [wireframe, setWireframe] = useState(false);
  const [selectedMesh, setSelectedMesh] = useState<string>();
  const [annotationId, setAnnotationId] = useState<string>();
  const [status, setStatus] = useState("Loading Smithsonian scan…");
  const [bookmark, setBookmark] = useState(0);
  const modelProps = useMemo(() => ({ assembly, quality, explode, clipping, wireframe, selectedMesh, onSelectMesh: setSelectedMesh, onStatus: setStatus, onAnnotation: setAnnotationId, cameraMode }), [assembly, quality, explode, clipping, wireframe, selectedMesh, cameraMode]);
  return <div className="model-inspector">
    <div className="model-stage"><ModelScene key={bookmark} {...modelProps} />
      {status && <div className={`model-state ${status.startsWith("Model unavailable") ? "error" : ""}`} role="status">{status}</div>}
      <div className="stage-caption"><span>SMITHSONIAN OPEN ACCESS · CC0</span><strong>1903 Wright Flyer</strong><span>Digitized historic object · scan, not manufacturing CAD</span></div>
      <div className="axis-glyph" aria-hidden="true">X <span>Y</span> Z</div>
    </div>
    <div className="model-controls">
      <div className="control-row"><span>VIEW</span><div className="segmented"><button className={cameraMode === "perspective" ? "active" : ""} onClick={() => setCameraMode("perspective")}>Perspective</button><button className={cameraMode === "orthographic" ? "active" : ""} onClick={() => setCameraMode("orthographic")}>Orthographic</button></div></div>
      <div className="control-row"><span>GEOMETRY</span><div className="segmented"><button className={!assembly ? "active" : ""} onClick={() => setAssembly(false)}>Whole scan</button><button className={assembly ? "active" : ""} onClick={() => setAssembly(true)}>3 scan parts</button></div></div>
      {assembly && <><label className="slider-row"><span>EXPLODE <b>{explode.toFixed(1)}</b></span><input aria-label="Explode scan parts" type="range" min="0" max="2" step="0.1" value={explode} onChange={(event) => setExplode(Number(event.target.value))} /></label>
        <div className="control-row"><span>LEVEL OF DETAIL</span><div className="segmented"><button className={quality === "thumb" ? "active" : ""} onClick={() => setQuality("thumb")}>Preview</button><button className={quality === "low" ? "active" : ""} onClick={() => setQuality("low")}>Detail</button></div></div></>}
      <label className="slider-row"><span>CLIPPING PLANE <b>{clipping >= 3.5 ? "off" : clipping.toFixed(1)}</b></span><input aria-label="Clipping plane" type="range" min="-3" max="4" step="0.1" value={clipping} onChange={(event) => setClipping(Number(event.target.value))} /></label>
      <div className="control-row"><label className="check"><input type="checkbox" checked={wireframe} onChange={(event) => setWireframe(event.target.checked)} /> Wireframe</label><button className="text-button" onClick={() => { setBookmark((value) => value + 1); setSelectedMesh(undefined); }}>Reset camera</button></div>
      <div className="model-measure"><span>Source record dimensions</span><strong>12.3 m <i>span</i> · 6.4 m <i>length</i> · 2.8 m <i>height</i></strong><small>Measurements come from the Smithsonian object record; no fabrication tolerances are inferred.</small></div>
      {selectedMesh && <p className="mesh-selection">SELECTED MESH <strong>{selectedMesh}</strong></p>}
      {assembly && <div className="annotation-list"><span className="eyebrow">SOURCE ANNOTATIONS</span>{assetManifest.annotations.map((annotation) => <button key={annotation.id} className={annotation.id === annotationId ? "active" : ""} onClick={() => setAnnotationId(annotation.id)}>{annotation.title}</button>)}{annotationId && <p>{assetManifest.annotations.find((annotation) => annotation.id === annotationId)?.description}</p>}</div>}
      <a className="external-link" href="https://www.si.edu/object/3d/1903-wright-flyer%3Ad8c62e5e-4ebc-11ea-b77f-2e728ce88125" target="_blank" rel="noreferrer">Open verified object record ↗</a>
    </div>
  </div>;
}
