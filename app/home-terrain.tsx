"use client";
import { useEffect, useRef, useState } from "react";
import * as T from "three";

// 首页首屏：大王山 Copernicus GLO-30 地表切片（public/relief/dawang.*，217 × 217）实时渲染。
// 黑白等高线，主强调色只用于研究扫描波。减少动态效果时只渲染一帧静态画面。
const N = 217;
const vertex = `varying vec3 p,n;varying float w;attribute float water;void main(){p=position;n=normal;w=water;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragment = `varying vec3 p,n;varying float w;uniform float time,scan;uniform vec2 summit;
float contour(float f){float d=max(.0001,fwidth(f));return 1.-smoothstep(.1*d,.9*d,abs(fract(f+.5)-.5));}
void main(){
 float h=p.y;
 vec3 N=normalize(n);
 float sun=clamp(dot(N,normalize(vec3(-.55,.75,-.35))),0.,1.);
 float high=smoothstep(0.,.9,h);
 float lines=.55*contour(h*22.)+.45*contour(h*4.4);
 float r=length(p.xz-summit),k=fract(time*.11),R=k*6.5;
 float front=(1.-smoothstep(0.,.38,abs(r-R)))*(1.-k);
 vec3 c=vec3(.05)+vec3(.1)*high+vec3(.22)*sun*sun*(.3+.7*high);
 c+=vec3(.85)*lines*(.3+.5*sun+.3*high);
 c=mix(c,vec3(.6,.54,1.),clamp(scan*front*(.2+1.4*lines),0.,.8));
 c=mix(c,vec3(.03,.03,.035)+vec3(.05)*lines,smoothstep(.35,.7,w));
 float edge=1.-smoothstep(3.2,5.2,length(p.xz));
 gl_FragColor=vec4(c,edge);
}`;

export default function HomeTerrain() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const canvas = ref.current!;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      // No WebGL: fall back to the static screenshot after this effect.
      queueMicrotask(() => setFailed(true));
      return;
    }
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(32, 1, 0.1, 100);
    let mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial> | undefined,
      raf = 0,
      visible = true,
      alive = true;
    const start = performance.now();
    const focus = new T.Vector3();
    function size() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // On wide screens shift the hill into the right part of the frame, beside the headline.
      if (w / h > 1.1) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }
    function frame(now: number) {
      raf = 0;
      if (!mesh) return;
      const t = (now - start) / 1000,
        still = reduced.matches;
      const a = still ? 2.4 : 2.4 + t * 0.03;
      const target = focus.clone();
      camera.position.set(target.x + Math.sin(a) * 7.0, target.y + 2.9, target.z + Math.cos(a) * 7.0);
      camera.lookAt(target);
      mesh.material.uniforms.time.value = t;
      mesh.material.uniforms.scan.value = still ? 0 : Math.min(1, t / 2);
      renderer.render(scene, camera);
      if (!still && visible && !document.hidden) raf = requestAnimationFrame(frame);
    }
    const wake = () => {
      if (!raf && alive) raf = requestAnimationFrame(frame);
    };
    Promise.all(["dem", "water"].map((e) => fetch("/relief/dawang." + e).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))))
      .then(([d, w]) => {
        if (!alive) return;
        const dem = new Int16Array(d),
          water = new Uint8Array(w);
        if (dem.length !== N * N || water.length !== N * N) throw Error("grid");
        let min = Infinity,
          top = 0;
        for (let i = 0; i < dem.length; i++) {
          if (water[i] < 128) min = Math.min(min, dem[i]);
          if (dem[i] > dem[top]) top = i;
        }
        const extent = 10,
          scale = (extent / 5600) * 3.8;
        const grid = new T.PlaneGeometry(extent, extent, N - 1, N - 1);
        grid.rotateX(-Math.PI / 2);
        const pos = grid.attributes.position,
          wet = new Float32Array(pos.count);
        for (let i = 0; i < pos.count; i++) {
          wet[i] = water[i] / 255;
          pos.setY(i, Math.max(-0.05, ((dem[i] - min) / 10) * scale) * (1 - wet[i] * 0.9));
        }
        grid.computeVertexNormals();
        grid.setAttribute("water", new T.BufferAttribute(wet, 1));
        const sx = ((top % N) / (N - 1) - 0.5) * extent,
          sz = (Math.floor(top / N) / (N - 1) - 0.5) * extent;
        focus.set(sx * 0.6, ((dem[top] - min) / 10) * scale * 0.35, sz * 0.6);
        mesh = new T.Mesh(
          grid,
          new T.ShaderMaterial({
            vertexShader: vertex,
            fragmentShader: fragment,
            transparent: true,
            uniforms: { time: { value: 0 }, scan: { value: 0 }, summit: { value: new T.Vector2(sx, sz) } },
          }),
        );
        scene.add(mesh);
        size();
        wake();
        canvas.dataset.ready = "1";
      })
      .catch(() => setFailed(true));
    const resize = new ResizeObserver(() => {
      size();
      wake();
    });
    resize.observe(canvas);
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) wake();
    });
    seen.observe(canvas);
    const onVisible = () => !document.hidden && wake();
    document.addEventListener("visibilitychange", onVisible);
    reduced.addEventListener("change", wake);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      resize.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
      reduced.removeEventListener("change", wake);
      mesh?.geometry.dispose();
      mesh?.material.dispose();
      renderer.dispose();
    };
  }, []);
  return failed ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="hp-terrain" src="/home/atlas.jpg" alt="大王山三维地形与研究地图" />
  ) : (
    <canvas ref={ref} className="hp-terrain" aria-label="大王山三维地形，等高线由 Copernicus GLO-30 地表高程实时生成" role="img" />
  );
}
