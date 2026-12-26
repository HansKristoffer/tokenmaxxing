import type * as THREE from "three";

/** A full-screen pass: a plane drawn with a shader material. */
export type Quad = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

/** Covers the picture with a 2x2 plane, whatever the camera. */
export const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
