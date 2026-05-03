import { useRef, useMemo, Component, ReactNode, useEffect } from "react";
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

interface AvatarHeadProps {
  imageBase64?: string | null;
  isSpeaking: boolean;
  isListening: boolean;
}

function Particles({ isSpeaking, isListening }: { isSpeaking: boolean; isListening: boolean }) {
  const count = 120;
  const mesh = useRef<THREE.Points>(null);

  const [positions, colors, sizes] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 1.5 + Math.random() * 2.5;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);
      const isCyan = Math.random() > 0.4;
      col[i * 3] = isCyan ? 0 : 0.55;
      col[i * 3 + 1] = isCyan ? 0.9 : 0.15;
      col[i * 3 + 2] = isCyan ? 1 : 0.95;
      sz[i] = 0.02 + Math.random() * 0.04;
    }
    return [pos, col, sz];
  }, []);

  useFrame((state) => {
    if (!mesh.current) return;
    const speed = isSpeaking ? 0.12 : isListening ? 0.08 : 0.04;
    mesh.current.rotation.y = state.clock.elapsedTime * speed;
    mesh.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.03) * 0.15;
    (mesh.current.material as THREE.PointsMaterial).opacity =
      isSpeaking ? 0.9 : isListening ? 0.7 : 0.5;
  });

  return (
    <points ref={mesh}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        <bufferAttribute attach="attributes-size" args={[sizes, 1]} />
      </bufferGeometry>
      <pointsMaterial size={0.03} vertexColors transparent opacity={0.5} sizeAttenuation />
    </points>
  );
}

function EnergyRing({ isSpeaking, isListening }: { isSpeaking: boolean; isListening: boolean }) {
  const ring1 = useRef<THREE.Mesh>(null);
  const ring2 = useRef<THREE.Mesh>(null);
  const ring3 = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (ring1.current) {
      ring1.current.rotation.x = t * 0.3;
      ring1.current.rotation.y = t * 0.5;
      const s = isSpeaking ? 1.6 + Math.sin(t * 5) * 0.15 : isListening ? 1.5 + Math.sin(t * 3) * 0.08 : 1.45;
      ring1.current.scale.setScalar(s);
      (ring1.current.material as THREE.MeshBasicMaterial).opacity = isSpeaking ? 0.35 : isListening ? 0.25 : 0.12;
    }
    if (ring2.current) {
      ring2.current.rotation.x = -t * 0.4;
      ring2.current.rotation.z = t * 0.2;
      const s = isSpeaking ? 1.8 + Math.sin(t * 4 + 1) * 0.12 : 1.7;
      ring2.current.scale.setScalar(s);
      (ring2.current.material as THREE.MeshBasicMaterial).opacity = isSpeaking ? 0.2 : 0.07;
    }
    if (ring3.current) {
      ring3.current.rotation.y = t * 0.6;
      ring3.current.rotation.z = -t * 0.3;
      const s = isListening ? 2.1 + Math.sin(t * 6 + 2) * 0.2 : 2.0;
      ring3.current.scale.setScalar(s);
      (ring3.current.material as THREE.MeshBasicMaterial).opacity = isListening ? 0.18 : 0.06;
    }
  });

  return (
    <group>
      <mesh ref={ring1}>
        <torusGeometry args={[0.9, 0.012, 16, 80]} />
        <meshBasicMaterial color="#00e5ff" transparent opacity={0.12} />
      </mesh>
      <mesh ref={ring2}>
        <torusGeometry args={[0.9, 0.008, 16, 80]} />
        <meshBasicMaterial color="#9c27b0" transparent opacity={0.07} />
      </mesh>
      <mesh ref={ring3}>
        <torusGeometry args={[0.9, 0.006, 16, 80]} />
        <meshBasicMaterial color="#00e5ff" transparent opacity={0.06} />
      </mesh>
    </group>
  );
}

function Lighting({ isSpeaking, isListening }: { isSpeaking: boolean; isListening: boolean }) {
  const cyanLight = useRef<THREE.PointLight>(null);
  const violetLight = useRef<THREE.PointLight>(null);
  const topLight = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (cyanLight.current) {
      const base = isSpeaking ? 3.5 : isListening ? 2.5 : 1.5;
      cyanLight.current.intensity = base + Math.sin(t * (isSpeaking ? 6 : 2)) * (isSpeaking ? 1.2 : 0.3);
    }
    if (violetLight.current) {
      violetLight.current.intensity = isSpeaking ? 1.8 + Math.sin(t * 4 + 1) * 0.6 : 0.8;
    }
    if (topLight.current) {
      topLight.current.intensity = isListening ? 2.5 + Math.sin(t * 8) * 0.8 : 1.2;
    }
  });

  return (
    <>
      <ambientLight intensity={0.25} color="#0a0520" />
      <pointLight ref={cyanLight} position={[-2.5, 1.5, 2.5]} color="#00e5ff" intensity={1.5} distance={12} />
      <pointLight ref={violetLight} position={[2.5, -1, -2]} color="#9c27b0" intensity={0.8} distance={10} />
      <pointLight ref={topLight} position={[0, 4, 1]} color="#ffffff" intensity={1.2} distance={15} />
      <directionalLight position={[0, 2, 4]} intensity={0.5} color="#e0f7ff" />
    </>
  );
}

function AvatarHead({ imageBase64, isSpeaking, isListening }: AvatarHeadProps) {
  const groupRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const outerGlowRef = useRef<THREE.Mesh>(null);

  const texture = useMemo(() => {
    if (!imageBase64) return null;
    const src = imageBase64.startsWith("data:") ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`;
    const tex = new THREE.TextureLoader().load(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [imageBase64]);

  const headMaterial = useMemo(() => {
    if (texture) {
      return new THREE.MeshPhysicalMaterial({
        map: texture,
        roughness: 0.55,
        metalness: 0.05,
        clearcoat: 0.3,
        clearcoatRoughness: 0.4,
      });
    }
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0d0825),
      roughness: 0.4,
      metalness: 0.2,
      clearcoat: 0.5,
      emissive: new THREE.Color(0x0a0520),
      emissiveIntensity: 0.5,
    });
  }, [texture]);

  const glowMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x00e5ff),
    transparent: true,
    opacity: 0.07,
    side: THREE.BackSide,
  }), []);

  const outerGlowMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x6a0dad),
    transparent: true,
    opacity: 0.04,
    side: THREE.BackSide,
  }), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (groupRef.current) {
      groupRef.current.rotation.y = Math.sin(t * 0.35) * 0.18;
      groupRef.current.rotation.x = Math.sin(t * 0.25) * 0.07;
    }
    if (glowRef.current) {
      const s = isSpeaking
        ? 1.2 + Math.sin(t * 7) * 0.06
        : isListening
        ? 1.18 + Math.sin(t * 4) * 0.04
        : 1.14 + Math.sin(t * 1.2) * 0.012;
      glowRef.current.scale.setScalar(s);
      (glowRef.current.material as THREE.MeshBasicMaterial).opacity = isSpeaking
        ? 0.16 + Math.sin(t * 7) * 0.06
        : isListening
        ? 0.13 + Math.sin(t * 4) * 0.03
        : 0.07;
    }
    if (outerGlowRef.current) {
      const s = isSpeaking ? 1.45 + Math.sin(t * 5) * 0.08 : 1.38;
      outerGlowRef.current.scale.setScalar(s);
      (outerGlowRef.current.material as THREE.MeshBasicMaterial).opacity = isSpeaking ? 0.08 : 0.04;
    }
  });

  return (
    <group ref={groupRef}>
      <mesh material={headMaterial} castShadow>
        <sphereGeometry args={[1.0, 128, 128]} />
      </mesh>

      <mesh ref={glowRef} material={glowMat}>
        <sphereGeometry args={[1.0, 48, 48]} />
      </mesh>

      <mesh ref={outerGlowRef} material={outerGlowMat}>
        <sphereGeometry args={[1.0, 32, 32]} />
      </mesh>

      <mesh position={[0, -1.22, 0]}>
        <cylinderGeometry args={[0.25, 0.32, 0.6, 32]} />
        <meshPhysicalMaterial color={0x080514} roughness={0.6} clearcoat={0.3} />
      </mesh>

      <mesh position={[0, -1.78, 0]}>
        <cylinderGeometry args={[0.55, 0.62, 0.75, 32]} />
        <meshPhysicalMaterial color={0x05030f} roughness={0.7} />
      </mesh>
    </group>
  );
}

function SceneContent({ imageBase64, isSpeaking, isListening }: AvatarHeadProps) {
  const { camera } = useThree();

  useEffect(() => {
    camera.position.set(0, 0, 3.8);
  }, [camera]);

  return (
    <>
      <Stars radius={100} depth={80} count={2000} factor={4} saturation={0.2} fade speed={0.3} />
      <Lighting isSpeaking={isSpeaking} isListening={isListening} />
      <Particles isSpeaking={isSpeaking} isListening={isListening} />
      <Float speed={0.8} rotationIntensity={0.04} floatIntensity={0.25}>
        <EnergyRing isSpeaking={isSpeaking} isListening={isListening} />
        <AvatarHead imageBase64={imageBase64} isSpeaking={isSpeaking} isListening={isListening} />
      </Float>
      <OrbitControls
        enableZoom={false}
        enablePan={false}
        minPolarAngle={Math.PI / 3.5}
        maxPolarAngle={(2.5 * Math.PI) / 4}
        autoRotate={false}
      />
    </>
  );
}

function Avatar2DFallback({
  imageBase64,
  isSpeaking,
  isListening,
}: {
  imageBase64?: string | null;
  isSpeaking: boolean;
  isListening: boolean;
}) {
  const src = imageBase64
    ? imageBase64.startsWith("data:")
      ? imageBase64
      : `data:image/jpeg;base64,${imageBase64}`
    : null;

  return (
    <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[hsl(270,70%,5%)] to-[hsl(240,60%,2%)]">
      <div className="relative">
        {(isSpeaking || isListening) && (
          <div className={`absolute inset-0 rounded-full animate-ping opacity-30 ${isListening ? "bg-primary" : "bg-secondary"}`}
            style={{ margin: "-20%" }} />
        )}
        <div
          className={`relative w-64 h-64 rounded-full overflow-hidden border-2 transition-all duration-300 ${
            isSpeaking
              ? "border-primary shadow-[0_0_60px_rgba(0,229,255,0.5)]"
              : isListening
              ? "border-green-400 shadow-[0_0_50px_rgba(74,222,128,0.4)]"
              : "border-primary/30 shadow-[0_0_30px_rgba(0,229,255,0.15)]"
          }`}
        >
          {src ? (
            <img src={src} alt="Avatar" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-muted flex items-center justify-center text-7xl font-display text-primary/30">
              ?
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface Avatar3DProps {
  imageBase64?: string | null;
  isSpeaking?: boolean;
  isListening?: boolean;
  className?: string;
}

export function Avatar3D({ imageBase64, isSpeaking = false, isListening = false, className = "" }: Avatar3DProps) {
  const webglAvailable = useMemo(() => checkWebGL(), []);

  const fallback = (
    <Avatar2DFallback imageBase64={imageBase64} isSpeaking={isSpeaking} isListening={isListening} />
  );

  if (!webglAvailable) {
    return <div className={`w-full h-full ${className}`}>{fallback}</div>;
  }

  return (
    <div className={`w-full h-full ${className}`}>
      <WebGLErrorBoundary fallback={fallback}>
        <Canvas
          camera={{ position: [0, 0, 3.8], fov: 45 }}
          style={{ background: "transparent" }}
          gl={{ antialias: true, alpha: true }}
        >
          <SceneContent imageBase64={imageBase64} isSpeaking={isSpeaking} isListening={isListening} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
