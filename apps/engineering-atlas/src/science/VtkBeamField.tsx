"use client";

import { useEffect, useRef, useState } from "react";
import type { SimulationResult } from "./types";

interface VtkHandle {
  render(): void;
  moveMarker(x: number, y: number, z: number): void;
  resize(): void;
  delete(): void;
}

/** A synthetic finite strip with a scalar field from the closed-form beam solver. */
export function VtkBeamField({ result, selected, exaggeration }: {
  result: SimulationResult;
  selected: number;
  exaggeration: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const handle = useRef<VtkHandle | null>(null);
  const selectedRef = useRef(selected);
  const [failure, setFailure] = useState("");
  const maxDeflection = result.summary[0]?.value ?? Math.max(...result.y);

  useEffect(() => { selectedRef.current = selected; }, [selected]);

  useEffect(() => {
    const scene = result.scene;
    if (result.modelId !== "beam" || !scene || !container.current) return;
    let cancelled = false;
    let resizeObserver: ResizeObserver | undefined;
    setFailure("");
    const load = async () => {
      try {
        await import("@kitware/vtk.js/Rendering/Profiles/Geometry");
        const [genericWindowModule, polyDataModule, dataArrayModule, mapperModule, actorModule, transferModule, sphereModule] = await Promise.all([
          import("@kitware/vtk.js/Rendering/Misc/GenericRenderWindow"),
          import("@kitware/vtk.js/Common/DataModel/PolyData"),
          import("@kitware/vtk.js/Common/Core/DataArray"),
          import("@kitware/vtk.js/Rendering/Core/Mapper"),
          import("@kitware/vtk.js/Rendering/Core/Actor"),
          import("@kitware/vtk.js/Rendering/Core/ColorTransferFunction"),
          import("@kitware/vtk.js/Filters/Sources/SphereSource"),
        ]);
        if (cancelled || !container.current) return;
        const genericWindow = genericWindowModule.default.newInstance({ background: [0.027, 0.075, 0.125] });
        genericWindow.setContainer(container.current);
        const renderer = genericWindow.getRenderer();
        const renderWindow = genericWindow.getRenderWindow();

        const count = result.x.length;
        const coordinates = new Float32Array(count * 2 * 3);
        const scalars = new Float32Array(count * 2);
        const polygons = new Uint32Array((count - 1) * 5);
        for (let index = 0; index < count; index += 1) {
          const x = scene[index * 3] - result.parameters.L / 2;
          const centerY = scene[index * 3 + 1] * exaggeration;
          for (let side = 0; side < 2; side += 1) {
            const vertex = index * 2 + side;
            coordinates[vertex * 3] = x;
            coordinates[vertex * 3 + 1] = centerY + (side === 0 ? -0.055 : 0.055);
            coordinates[vertex * 3 + 2] = 0;
            scalars[vertex] = result.y[index];
          }
          if (index < count - 1) {
            const start = index * 5;
            polygons[start] = 4;
            polygons[start + 1] = index * 2;
            polygons[start + 2] = index * 2 + 2;
            polygons[start + 3] = index * 2 + 3;
            polygons[start + 4] = index * 2 + 1;
          }
        }
        const mesh = polyDataModule.default.newInstance();
        mesh.getPoints().setData(coordinates, 3);
        mesh.getPolys().setData(polygons);
        mesh.getPointData().setScalars(dataArrayModule.default.newInstance({ name: "Synthetic deflection (mm)", values: scalars, numberOfComponents: 1 }));

        const palette = transferModule.default.newInstance();
        palette.addRGBPoint(0, 0.16, 0.42, 0.67);
        palette.addRGBPoint(maxDeflection * 0.5, 0.27, 0.78, 0.74);
        palette.addRGBPoint(maxDeflection || 1, 0.96, 0.72, 0.37);
        const mapper = mapperModule.default.newInstance();
        mapper.setInputData(mesh);
        mapper.setLookupTable(palette);
        mapper.setScalarRange(0, maxDeflection || 1);
        mapper.setScalarModeToUsePointData();
        mapper.setColorModeToMapScalars();
        const actor = actorModule.default.newInstance();
        actor.setMapper(mapper);
        renderer.addActor(actor);

        const markerSource = sphereModule.default.newInstance({ radius: Math.max(0.02, result.parameters.L * 0.02), thetaResolution: 12, phiResolution: 12 });
        const markerMapper = mapperModule.default.newInstance();
        markerMapper.setInputConnection(markerSource.getOutputPort());
        const marker = actorModule.default.newInstance();
        marker.setMapper(markerMapper);
        marker.getProperty().setColor(1, 1, 1);
        renderer.addActor(marker);
        const camera = renderer.getActiveCamera();
        camera.setPosition(0, 0.6, 4.2);
        camera.setFocalPoint(0, -0.05, 0);
        camera.setViewUp(0, 1, 0);
        renderer.resetCamera();
        camera.zoom(1.6);
        renderer.resetCameraClippingRange();
        const active: VtkHandle = {
          render: () => renderWindow.render(),
          moveMarker: (x, y, z) => { markerSource.setCenter(x, y, z); renderWindow.render(); },
          resize: () => genericWindow.resize(),
          delete: () => { genericWindow.delete(); },
        };
        handle.current = active;
        const currentIndex = selectedRef.current;
        active.moveMarker(scene[currentIndex * 3] - result.parameters.L / 2, scene[currentIndex * 3 + 1] * exaggeration, 0.02);
        active.resize();
        resizeObserver = new ResizeObserver(() => active.resize());
        resizeObserver.observe(container.current);
      } catch (error) {
        if (!cancelled) setFailure(error instanceof Error ? error.message : "vtk.js view unavailable");
      }
    };
    void load();
    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      handle.current?.delete();
      handle.current = null;
    };
  }, [result, exaggeration, maxDeflection]);

  useEffect(() => {
    if (!result.scene || !handle.current) return;
    handle.current.moveMarker(result.scene[selected * 3] - result.parameters.L / 2, result.scene[selected * 3 + 1] * exaggeration, 0.02);
  }, [result, selected, exaggeration]);

  return <div className="science-vtk-panel">
    <div className="science-panel-heading"><span>VTK.JS FIELD VIEW</span><span>DERIVED / SYNTHETIC</span></div>
    {failure ? <div className="science-vtk-fallback" role="status">Scientific mesh view unavailable: {failure}. The plotted beam curve and values remain available.</div> : <div className="science-vtk-container" ref={container} aria-label="Synthetic beam deflection scalar field" />}
    <div className="science-vtk-legend"><span>DEFLECTION FIELD · mm</span><span className="science-vtk-gradient" /><span>0</span><span>{maxDeflection.toFixed(3)}</span></div>
    <p>Computed Euler–Bernoulli strip; color maps deflection in mm. Geometry is amplified {exaggeration}× for visibility; selected point follows the numerical trace. This is not a measured mesh.</p>
  </div>;
}
