import { useRef, useMemo, Component, ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Float, Stars } from "@react-three/drei";
import * as THREE from "three";

class WebGLErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode; fallback: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface AvatarHeadProps {
  imageBase64?: string | null;
  isSpeaking: boolean;
}

function Particles() {
  const count = 60;
  const mesh = useRef<THREE.Points>(null);

  const [positions, colors] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 1.8 + Math.random() * 1.2;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);
      const isCyan = Math.random() > 0.5;
      col[i * 3] = isCyan ? 0 : 0.6;
      col[i * 3 + 1] = isCyan ? 0.9 : 0.2;
      col[i * 3 + 2] = isCyan ? 1 : 1;
    }
    return [pos, col];
  }, []);

  useFrame((state) => {
    if (mesh.current) {
      mesh.current.rotation.y = state.clock.elapsedTime * 0.05;
      mesh.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.03) * 0.1;
    }
  });

  return (
    <points ref={mesh}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.025} vertexColors transparent opacity={0.7} sizeAttenuation />
    </points>
  );
}

function RimLight({ isSpeaking }: { isSpeaking: boolean }) {
  const light = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    if (light.current) {
      const base = isSpeaking ? 2.5 : 1.2;
      light.current.intensity = base + Math.sin(state.clock.elapsedTime * 3) * (isSpeaking ? 0.8 : 0.2);
    }
  });

  return (
    <>
      <pointLight ref={light} position={[-2, 1, 2]} color="#00e5ff" intensity={1.2} />
      <pointLight position={[2, -1, -2]} color="#9c27b0" intensity={0.8} />
      <ambientLight intensity={0.3} color="#1a0533" />
      <directionalLight position={[0, 3, 3]} intensity={0.6} color="#e0f7ff" />
    </>
  );
}

function AvatarHead({ imageBase64, isSpeaking }: AvatarHeadProps) {
  const headRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const neckRef = useRef<THREE.Mesh>(null);

  const texture = useMemo(() => {
    if (!imageBase64) return null;
    const src = imageBase64.startsWith("data:") ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`;
    const tex = new THREE.TextureLoader().load(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [imageBase64]);

  const faceMaterial = useMemo(() => {
    if (texture) {
      return new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.6,
        metalness: 0.1,
      });
    }
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x1a0a2e),
      roughness: 0.5,
      metalness: 0.3,
      emissive: new THREE.Color(0x0d1b40),
      emissiveIntensity: 0.3,
    });
  }, [texture]);

  const glowMaterial = useMemo(() => new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x00e5ff),
    transparent: true,
    opacity: 0.08,
    side: THREE.BackSide,
  }), []);

  useFrame((state) => {
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.4) * 0.12;
      headRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.3) * 0.06;
    }
    if (glowRef.current) {
      const scale = isSpeaking
        ? 1.18 + Math.sin(state.clock.elapsedTime * 4) * 0.04
        : 1.15 + Math.sin(state.clock.elapsedTime * 1.5) * 0.01;
      glowRef.current.scale.setScalar(scale);
      (glowRef.current.material as THREE.MeshBasicMaterial).opacity = isSpeaking
        ? 0.12 + Math.sin(state.clock.elapsedTime * 4) * 0.05
        : 0.08;
    }
    if (neckRef.current && isSpeaking) {
      neckRef.current.scale.y = 1 + Math.sin(state.clock.elapsedTime * 8) * 0.015;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      <mesh ref={headRef} material={faceMaterial} castShadow>
        <sphereGeometry args={[0.85, 64, 64]} />
      </mesh>

      <mesh ref={glowRef} material={glowMaterial}>
        <sphereGeometry args={[0.85, 32, 32]} />
      </mesh>

      <mesh ref={neckRef} position={[0, -1.05, 0]}>
        <cylinderGeometry args={[0.22, 0.28, 0.5, 32]} />
        <meshStandardMaterial color={0x0d0920} roughness={0.7} />
      </mesh>

      <mesh position={[0, -1.5, 0]}>
        <cylinderGeometry args={[0.5, 0.55, 0.6, 32]} />
        <meshStandardMaterial color={0x080614} roughness={0.8} />
      </mesh>
    </group>
  );
}

function SceneContent({ imageBase64, isSpeaking }: AvatarHeadProps) {
  const { camera } = useThree();
  useMemo(() => {
    camera.position.set(0, 0, 3.2);
  }, [camera]);

  return (
    <>
      <Stars radius={80} depth={60} count={1200} factor={3} saturation={0.3} fade speed={0.5} />
      <RimLight isSpeaking={isSpeaking} />
      <Particles />
      <Float speed={1.2} rotationIntensity={0.08} floatIntensity={0.3}>
        <AvatarHead imageBase64={imageBase64} isSpeaking={isSpeaking} />
      </Float>
      <OrbitControls
        enableZoom={false}
        enablePan={false}
        minPolarAngle={Math.PI / 3}
        maxPolarAngle={(2 * Math.PI) / 3}
        autoRotate={false}
      />
    </>
  );
}

interface Avatar3DProps {
  imageBase64?: string | null;
  isSpeaking?: boolean;
  className?: string;
}

function Avatar2DFallback({ imageBase64, isSpeaking }: { imageBase64?: string | null; isSpeaking: boolean }) {
  const src = imageBase64
    ? imageBase64.startsWith("data:") ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`
    : null;

  return (
    <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[hsl(270,70%,6%)] to-[hsl(240,60%,3%)]">
      <div className={`relative w-56 h-56 rounded-full overflow-hidden border-2 transition-all duration-300 ${isSpeaking ? "border-primary shadow-[0_0_40px_rgba(0,229,255,0.4)]" : "border-primary/30 shadow-[0_0_20px_rgba(0,229,255,0.15)]"}`}>
        {src ? (
          <img src={src} alt="Avatar" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-muted flex items-center justify-center text-6xl font-display text-primary/40">
            ?
          </div>
        )}
        {isSpeaking && (
          <div className="absolute inset-0 bg-primary/10 animate-pulse rounded-full" />
        )}
      </div>
    </div>
  );
}

function checkWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

export function Avatar3D({ imageBase64, isSpeaking = false, className = "" }: Avatar3DProps) {
  const webglAvailable = useMemo(() => checkWebGL(), []);

  if (!webglAvailable) {
    return (
      <div className={`w-full h-full ${className}`}>
        <Avatar2DFallback imageBase64={imageBase64} isSpeaking={isSpeaking} />
      </div>
    );
  }

  return (
    <div className={`w-full h-full ${className}`}>
      <WebGLErrorBoundary fallback={<Avatar2DFallback imageBase64={imageBase64} isSpeaking={isSpeaking} />}>
        <Canvas
          camera={{ position: [0, 0, 3.2], fov: 50 }}
          style={{ background: "transparent" }}
          gl={{ antialias: true, alpha: true }}
        >
          <SceneContent imageBase64={imageBase64} isSpeaking={isSpeaking} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
