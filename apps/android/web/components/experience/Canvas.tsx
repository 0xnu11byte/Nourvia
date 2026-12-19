/* eslint-disable react-hooks/immutability -- The render scheduler and Three objects are intentionally mutable outside React rendering. */
"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrthographicCamera } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as T from "three";
import { model, vec, sites } from "./model";
import type { Timeline } from "./Story";
const keys = [
  [0, 0.35, 0, 11.8, 6, 10],
  [-1.6, 0.95, -1, 6, 4, 8],
  [-1.9, 0.86, -0.21, 5.35, 2, 9],
  [-0.35, 0.62, 2.34, 4.8, -4, 8],
  [1.2, 0.35, 0, 10, 1, 18],
  [1.3, 0.4, 0.55, 9, 3, 11],
  [2, 0.45, 0.35, 8.3, 7, 9],
  [-3.6, 0.55, 1.6, 4.6, 5, 8],
  [0, 0.35, 0, 11.8, 6, 10],
];
export type Props = { track: Timeline; ready: () => void; lost: () => void };
function City({ track, ready, lost }: Props) {
  const city = useMemo(() => model(), []),
    { gl, invalidate, setDpr } = useThree();
  const rig = useMemo(
    () => ({
      target: vec(0, 0.35, 0),
      position: vec(6, 10, 12),
      desired: vec(0, 0, 0),
      focus: vec(0, 0, 0),
      point: vec(0, 0, 0),
      direction: vec(0, 0, 0),
      span: 12.6,
      last: -1,
      phase: 0,
      slow: 0,
      started: false,
    }),
    [],
  );
  const mounted = useRef(false);
  useEffect(() => {
    track.render = invalidate;
    const el = gl.domElement;
    el.addEventListener("webglcontextlost", lost);
    return () => {
      el.removeEventListener("webglcontextlost", lost);
      track.render = () => {};
      city.root.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.geometry.dispose();
          m.material.dispose();
          if (m instanceof T.InstancedMesh) m.dispose();
        }
      });
    };
  }, [city, gl, invalidate, lost, track]);
  useFrame(({ camera, size }, dt) => {
    if (
      !track.visible ||
      document.hidden ||
      !(camera instanceof T.OrthographicCamera)
    )
      return;
    if (!mounted.current) {
      mounted.current = true;
      requestAnimationFrame(ready);
    }
    const step = track.chapter,
      k = keys[step],
      t = Math.min(dt, 0.08);
    if (rig.last !== step) {
      rig.last = step;
      rig.phase = 0;
    }
    rig.phase = Math.min(1, rig.phase + t / (step === 5 ? 2.7 : 1.22));
    const mix = 1 - Math.exp(-t * 5.6);
    rig.focus.set(k[0], k[1] + 0.13 * (track.progress * 8 - step), k[2]);
    rig.target.lerp(rig.focus, mix);
    rig.desired.set(k[4] + track.x * 1.28, k[5] + track.y * 1.15, 12);
    rig.position.lerp(rig.desired, mix);
    rig.span += (k[3] - rig.span) * mix;
    camera.position.copy(rig.position).add(rig.target);
    camera.lookAt(rig.target);
    camera.zoom = Math.min(size.width, size.height * 1.27) / rig.span;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const pct = rig.phase,
      detail =
        step === 1 || step === 2 ? 0 : step === 3 ? 1 : step === 7 ? 5 : -1;
    city.islands.forEach((island, i) => {
      island.visible = detail === -1 || i === detail;
    });
    city.chart.visible = detail === 0 || detail === -1;
    city.van.visible = city.dots.visible = detail === -1;
    city.loads.forEach((load, i) => {
      load.visible = step === 4 || step === 6;
      if (load.visible) {
        const progress = Math.min(1, Math.max(0, pct * 2 - i));
        const [x, z] = sites[3 + i];
        load.position.set(
          -0.36 + (x + 0.36) * progress,
          0.72 + 0.8 * Math.sin(progress * Math.PI),
          2.34 + (z - 1.43) * progress,
        );
        load.scale.setScalar(0.6);
      }
    });
    city.paths.forEach((p) => {
      p.road.visible = p.line.visible = detail === -1;
    });
    city.paths.forEach(({ line }, i) => {
      line.material.color.set(
        step === 5 && pct < 0.5
          ? "#FFBD59"
          : i < 2
            ? "#45D9F5"
            : i === 4
              ? "#FFBD59"
              : "#86DFF4",
      );
      const progress =
        i < 2 && [0, 4, 5, 6].includes(step)
          ? Math.max(
              0,
              Math.min(
                1,
                (step === 5 ? Math.max(0, pct - 0.45) * 1.82 : pct) * 2 - i,
              ),
            )
          : 1;
      line.geometry.setDrawRange(0, Math.floor(48 * progress) * 36);
    });
    const path = city.paths[step === 6 && pct > 0.5 ? 1 : 0].curve,
      move =
        step === 6
          ? pct <= 0.5
            ? pct * 2
            : pct * 2 - 1
          : step === 5
            ? 0.14 + 0.42 * Math.max(0, pct * 2 - 1)
            : 0.38;
    path.getPoint(move, city.van.position);
    city.van.position.y += 0.14;
    path.getTangent(move, rig.direction);
    city.van.rotation.y = -Math.atan2(rig.direction.z, rig.direction.x);
    city.chart.scale.y = track.demand / 172;
    // Follow the already scheduled chapter animation; no additional idle render loop.
    city.steam.visible = detail === 0 || detail === -1;
    city.steam.children.forEach((puff, i) => {
      const phase = (pct * 0.7 + i * 0.21) % 1;
      puff.position.y = 0.71 + phase * 0.23;
      puff.scale.setScalar(0.13 + phase * 0.08);
    });
    track.labels.forEach((el, i) => {
      if (!el) return;
      const [x, z] = sites[i];
      rig.point.set(x, i === 0 ? 2.76 : 1.54, z).project(camera);
      el.style.left = Math.max(14, Math.min(86, (rig.point.x + 1) * 50)) + "%";
      el.style.top = Math.max(15, Math.min(86, (1 - rig.point.y) * 50)) + "%";
    });
    if (dt > 0.048 && dt < 0.5 && ++rig.slow === 7) {
      setDpr(0.8);
      track.tier = "low";
    }
    if (
      pct < 1 ||
      rig.position.distanceToSquared(rig.desired) +
        rig.target.distanceToSquared(rig.focus) >
        0.00002 ||
      Math.abs(rig.span - k[3]) > 0.003
    )
      invalidate();
  });
  return (
    <>
      <OrthographicCamera
        makeDefault
        position={[6, 10, 12]}
        near={0.1}
        far={90}
      />
      <hemisphereLight intensity={1.65} color="#EEF4FF" groundColor="#74839C" />
      <directionalLight
        castShadow
        position={[-4, 9, 4]}
        intensity={2.32}
        color="#FFE3BC"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-bottom={-7}
        shadow-camera-top={7}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[4, 3, -6]} color="#B5E7FF" intensity={1.5} />
      <primitive object={city.root} />
    </>
  );
}
export default function Network(p: Props) {
  return (
    <Canvas
      shadows={p.track.tier === "high" ? "percentage" : false}
      dpr={[0.8, p.track.tier === "high" ? 1.5 : 1]}
      frameloop="demand"
      gl={{ alpha: true, antialias: true }}
      fallback={<span />}
    >
      <City {...p} />
    </Canvas>
  );
}
