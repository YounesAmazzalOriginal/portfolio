import * as THREE from 'three';
import { CONSTELLATION_CONFIG } from './config.js';
import { createDotTexture } from './dotTexture.js';
import { PointerTracker } from './pointerTracker.js';

export class ConstellationBackground {
  constructor(container, options = {}) {
    this.container = container;
    this.config = {
      ...CONSTELLATION_CONFIG,
      ...options,
      bounds: {
        ...CONSTELLATION_CONFIG.bounds,
        ...(options.bounds || {}),
      },
    };

    this.rafId = null;
    this.time = 0;
    this._initScene();
    this._initParticles();
    this._initLines();
    this._bindEvents();
    this.animate();
  }

  _initScene() {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      55,
      this.container.clientWidth / Math.max(this.container.clientHeight, 1),
      0.1,
      100
    );
    this.camera.position.z = this.config.cameraZ;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.container.appendChild(this.renderer.domElement);

    this.pointer = new PointerTracker(this.camera, 0.11);
  }

  _initParticles() {
    const count = this.config.particleCount;
    const { x, y, z } = this.config.bounds;
    const speed = this.config.baseSpeed;

    this.positions = new Float32Array(count * 3);
    this.homePositions = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const px = (Math.random() - 0.5) * x * 2;
      const py = (Math.random() - 0.5) * y * 2;
      const pz = (Math.random() - 0.5) * z * 2;

      this.positions[i3] = px;
      this.positions[i3 + 1] = py;
      this.positions[i3 + 2] = pz;

      this.homePositions[i3] = px;
      this.homePositions[i3 + 1] = py;
      this.homePositions[i3 + 2] = pz;

      this.velocities[i3] = (Math.random() - 0.5) * speed * 2;
      this.velocities[i3 + 1] = (Math.random() - 0.5) * speed * 2;
      this.velocities[i3 + 2] = (Math.random() - 0.5) * speed;
    }

    this.pointsGeometry = new THREE.BufferGeometry();
    this.pointsGeometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.dotTexture = createDotTexture(32);
    this.pointsMaterial = new THREE.PointsMaterial({
      color: this.config.pointColor,
      size: 0.16,
      map: this.dotTexture,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.pointsMesh = new THREE.Points(this.pointsGeometry, this.pointsMaterial);
    this.scene.add(this.pointsMesh);
  }

  _initLines() {
    const count = this.config.particleCount;
    const maxMeshSegments = count * this.config.maxConnectionsPerNode;
    const maxTotalSegments = maxMeshSegments + this.config.maxCursorLinks;

    this.linePositions = new Float32Array(maxTotalSegments * 6);
    this.lineColors = new Float32Array(maxTotalSegments * 6);
    this.baseLineColor = new THREE.Color(this.config.lineColor);
    this.cursorLineColor = new THREE.Color(this.config.cursorLineColor);

    this.linesGeometry = new THREE.BufferGeometry();
    this.linesGeometry.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
    this.linesGeometry.setAttribute('color', new THREE.BufferAttribute(this.lineColors, 3));

    this.linesMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.linesMesh = new THREE.LineSegments(this.linesGeometry, this.linesMaterial);
    this.scene.add(this.linesMesh);
  }

  _bindEvents() {
    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  _onResize() {
    const width = this.container.clientWidth;
    const height = Math.max(this.container.clientHeight, 1);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  }

  _updateCameraParallax() {
    const targetX = this.pointer.smoothNdc.x * this.config.parallaxStrength;
    const targetY = this.pointer.smoothNdc.y * this.config.parallaxStrength;

    this.camera.position.x += (targetX - this.camera.position.x) * 0.05;
    this.camera.position.y += (targetY - this.camera.position.y) * 0.05;
    this.camera.lookAt(0, 0, 0);
  }

  _updateParticles() {
    this.time += 0.008;
    const posAttr = this.pointsGeometry.attributes.position;
    const arr = posAttr.array;
    const { x, y, z } = this.config.bounds;
    const {
      baseSpeed,
      cursorPullStrength,
      cursorSwirlStrength,
      cursorRepelCore,
      damping,
    } = this.config;

    const pxCursor = this.pointer.smoothWorld.x;
    const pyCursor = this.pointer.smoothWorld.y;
    const vxCursor = this.pointer.velocity.x;
    const vyCursor = this.pointer.velocity.y;
    const hasCursor = pxCursor < 500;

    for (let i = 0; i < this.config.particleCount; i++) {
      const i3 = i * 3;
      let px = arr[i3];
      let py = arr[i3 + 1];
      let pz = arr[i3 + 2];

      // Smooth organic wave drift
      const waveX = Math.cos(py * 0.35 + this.time + i * 0.07) * baseSpeed * 0.25;
      const waveY = Math.sin(px * 0.35 - this.time * 0.9 + i * 0.05) * baseSpeed * 0.25;
      const waveZ = Math.sin(px * 0.2 + py * 0.2 + this.time * 0.6) * baseSpeed * 0.15;

      this.velocities[i3] += waveX;
      this.velocities[i3 + 1] += waveY;
      this.velocities[i3 + 2] += waveZ;

      // Smooth cursor attraction + gentle swirl + slipstream
      if (hasCursor) {
        const dx = pxCursor - px;
        const dy = pyCursor - py;
        const distSq = dx * dx + dy * dy + 0.0001;
        const dist = Math.sqrt(distSq);

        if (dist < 11) {
          const falloff = 1 - dist / 11;
          const nx = dx / dist;
          const ny = dy / dist;

          // Pull toward cursor, easing off right on top of the core so lines stretch smoothly
          const pull =
            dist > cursorRepelCore
              ? cursorPullStrength * falloff * 1.4
              : -cursorPullStrength * (1 - dist / cursorRepelCore) * 1.6;

          // Tangential swirl around cursor
          const tx = -ny;
          const ty = nx;

          this.velocities[i3] +=
            nx * pull + tx * cursorSwirlStrength * falloff + vxCursor * falloff * 0.08;
          this.velocities[i3 + 1] +=
            ny * pull + ty * cursorSwirlStrength * falloff + vyCursor * falloff * 0.08;
        }
      }

      // Soft tether back toward home region so the web stays evenly distributed
      this.velocities[i3] += (this.homePositions[i3] - px) * 0.00035;
      this.velocities[i3 + 1] += (this.homePositions[i3 + 1] - py) * 0.00035;
      this.velocities[i3 + 2] += (this.homePositions[i3 + 2] - pz) * 0.00035;

      this.velocities[i3] *= damping;
      this.velocities[i3 + 1] *= damping;
      this.velocities[i3 + 2] *= damping;

      px += this.velocities[i3];
      py += this.velocities[i3 + 1];
      pz += this.velocities[i3 + 2];

      if (px > x) {
        px = x;
        this.velocities[i3] *= -0.6;
      } else if (px < -x) {
        px = -x;
        this.velocities[i3] *= -0.6;
      }

      if (py > y) {
        py = y;
        this.velocities[i3 + 1] *= -0.6;
      } else if (py < -y) {
        py = -y;
        this.velocities[i3 + 1] *= -0.6;
      }

      if (pz > z) {
        pz = z;
        this.velocities[i3 + 2] *= -0.6;
      } else if (pz < -z) {
        pz = -z;
        this.velocities[i3 + 2] *= -0.6;
      }

      arr[i3] = px;
      arr[i3 + 1] = py;
      arr[i3 + 2] = pz;
    }

    posAttr.needsUpdate = true;
  }

  _updateLines() {
    const arr = this.pointsGeometry.attributes.position.array;
    const count = this.config.particleCount;
    const maxDist = this.config.maxDistance;
    const maxDistSq = maxDist * maxDist;
    const maxPerNode = this.config.maxConnectionsPerNode;
    const maxOpacity = this.config.maxLineOpacity;
    const { r: baseR, g: baseG, b: baseB } = this.baseLineColor;

    let vertexIndex = 0;
    let colorIndex = 0;
    let activeSegments = 0;

    // Dense neighbor-to-neighbor web lines
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const ax = arr[i3];
      const ay = arr[i3 + 1];
      const az = arr[i3 + 2];
      let nodeLinks = 0;

      for (let j = i + 1; j < count; j++) {
        if (nodeLinks >= maxPerNode) break;

        const j3 = j * 3;
        const bx = arr[j3];
        const by = arr[j3 + 1];
        const bz = arr[j3 + 2];

        const dx = ax - bx;
        const dy = ay - by;
        const dz = az - bz;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < maxDistSq) {
          const factor = 1 - Math.sqrt(distSq) / maxDist;
          const alpha = factor * factor * maxOpacity;
          const r = baseR * alpha;
          const g = baseG * alpha;
          const b = baseB * alpha;

          this.linePositions[vertexIndex++] = ax;
          this.linePositions[vertexIndex++] = ay;
          this.linePositions[vertexIndex++] = az;
          this.linePositions[vertexIndex++] = bx;
          this.linePositions[vertexIndex++] = by;
          this.linePositions[vertexIndex++] = bz;

          this.lineColors[colorIndex++] = r;
          this.lineColors[colorIndex++] = g;
          this.lineColors[colorIndex++] = b;
          this.lineColors[colorIndex++] = r;
          this.lineColors[colorIndex++] = g;
          this.lineColors[colorIndex++] = b;

          activeSegments++;
          nodeLinks++;
        }
      }
    }

    // Smooth web filaments radiating toward the cursor
    const cx = this.pointer.smoothWorld.x;
    const cy = this.pointer.smoothWorld.y;
    if (cx < 500) {
      const linkRadius = this.config.cursorLinkRadius;
      const linkRadiusSq = linkRadius * linkRadius;
      const maxCursorLinks = this.config.maxCursorLinks;
      const maxCursorOpacity = this.config.maxCursorLineOpacity;
      const { r: curR, g: curG, b: curB } = this.cursorLineColor;
      let cursorLinks = 0;

      for (let i = 0; i < count && cursorLinks < maxCursorLinks; i++) {
        const i3 = i * 3;
        const ax = arr[i3];
        const ay = arr[i3 + 1];
        const az = arr[i3 + 2];

        const dx = ax - cx;
        const dy = ay - cy;
        const distSq = dx * dx + dy * dy;

        if (distSq < linkRadiusSq) {
          const factor = 1 - Math.sqrt(distSq) / linkRadius;
          const alpha = factor * maxCursorOpacity;

          // Endpoint 1: brighter near cursor
          const r1 = curR * alpha;
          const g1 = curG * alpha;
          const b1 = curB * alpha;

          // Endpoint 2: slightly softer at particle
          const r2 = baseR * alpha * 0.7;
          const g2 = baseG * alpha * 0.7;
          const b2 = baseB * alpha * 0.7;

          this.linePositions[vertexIndex++] = cx;
          this.linePositions[vertexIndex++] = cy;
          this.linePositions[vertexIndex++] = 0;
          this.linePositions[vertexIndex++] = ax;
          this.linePositions[vertexIndex++] = ay;
          this.linePositions[vertexIndex++] = az;

          this.lineColors[colorIndex++] = r1;
          this.lineColors[colorIndex++] = g1;
          this.lineColors[colorIndex++] = b1;
          this.lineColors[colorIndex++] = r2;
          this.lineColors[colorIndex++] = g2;
          this.lineColors[colorIndex++] = b2;

          activeSegments++;
          cursorLinks++;
        }
      }
    }

    this.linesGeometry.setDrawRange(0, activeSegments * 2);
    this.linesGeometry.attributes.position.needsUpdate = true;
    this.linesGeometry.attributes.color.needsUpdate = true;
  }

  animate() {
    this.rafId = requestAnimationFrame(() => this.animate());

    this.pointer.update();
    this._updateCameraParallax();
    this._updateParticles();
    this._updateLines();

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    this.pointer.dispose();

    this.pointsGeometry.dispose();
    this.pointsMaterial.dispose();
    this.dotTexture.dispose();

    this.linesGeometry.dispose();
    this.linesMaterial.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}