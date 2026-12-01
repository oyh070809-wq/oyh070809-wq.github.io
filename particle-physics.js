/** A critically damped spring keeps each point tied to its photograph. */
export class ParticleField {
  constructor(homes, seeds) {
    this.homes = homes;
    this.seeds = seeds;
    this.positions = homes.slice();
    this.offsets = new Float32Array(homes.length);
    this.velocities = new Float32Array(homes.length);
    this.directions = new Float32Array(homes.length);
    for (let i = 0; i < seeds.length; i++) {
      const angle = seeds[i] * Math.PI * 2;
      this.directions[i * 2] = Math.cos(angle);
      this.directions[i * 2 + 1] = Math.sin(angle);
    }
  }

  disperse(distance) {
    for (let i = 0; i < this.seeds.length; i++) {
      const j = i * 2;
      const spread = distance * (.45 + this.seeds[i]);
      this.offsets[j] = this.directions[j] * spread;
      this.offsets[j + 1] = this.directions[j + 1] * spread;
      this.velocities[j] = this.velocities[j + 1] = 0;
    }
  }

  step(seconds, pointer, radius, strength = 1) {
    const dt = Math.min(Math.max(seconds, 0), .05);
    const omega = 10;
    const decay = Math.exp(-omega * dt);
    const radiusSquared = radius * radius;
    let energy = 0;
    for (let i = 0; i < this.seeds.length; i++) {
      const j = i * 2;
      let targetX = 0, targetY = 0;
      if (pointer) {
        const dx = this.homes[j] - pointer.x;
        const dy = this.homes[j + 1] - pointer.y;
        const squared = dx * dx + dy * dy;
        if (squared < radiusSquared) {
          const distance = Math.sqrt(squared);
          const nx = distance > .01 ? dx / distance : this.directions[j];
          const ny = distance > .01 ? dy / distance : this.directions[j + 1];
          const influence = Math.pow(1 - distance / radius, 1.3);
          const push = radius * influence * strength;
          const scatter = .8 + this.seeds[i] * .8;
          targetX = push * (nx * scatter - ny * .26 + this.directions[j] * .3);
          targetY = push * (ny * scatter + nx * .26 + this.directions[j + 1] * .3);
        }
      }
      const errorX = this.offsets[j] - targetX;
      const errorY = this.offsets[j + 1] - targetY;
      const tempX = (this.velocities[j] + omega * errorX) * dt;
      const tempY = (this.velocities[j + 1] + omega * errorY) * dt;
      this.offsets[j] = targetX + (errorX + tempX) * decay;
      this.offsets[j + 1] = targetY + (errorY + tempY) * decay;
      this.velocities[j] = (this.velocities[j] - omega * tempX) * decay;
      this.velocities[j + 1] = (this.velocities[j + 1] - omega * tempY) * decay;
      this.positions[j] = this.homes[j] + this.offsets[j];
      this.positions[j + 1] = this.homes[j + 1] + this.offsets[j + 1];
      energy = Math.max(energy, Math.abs(this.offsets[j]), Math.abs(this.offsets[j + 1]), Math.abs(this.velocities[j]) * .1, Math.abs(this.velocities[j + 1]) * .1);
    }
    return energy > .025;
  }
}
