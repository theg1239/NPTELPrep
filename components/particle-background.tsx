'use client';

import { useEffect, useState } from 'react';

const ParticleBackground = () => {
  const [particles, setParticles] = useState<number[]>([]);

  useEffect(() => {
    setParticles(Array.from(Array(50).keys()));
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden">
      {particles.map(i => (
        <div
          key={i}
          className="animate-float absolute rounded-full bg-blue-500 opacity-20"
          style={{
            top: `${(((i * 37) % 101) / 101) * 100}%`,
            left: `${(((i * 59) % 97) / 97) * 100}%`,
            width: `${(((i * 13) % 17) / 17) * 4 + 1}px`,
            height: `${(((i * 13) % 17) / 17) * 4 + 1}px`,
            animationDelay: `${((i % 7) / 7) * 5}s`,
          }}
        />
      ))}
    </div>
  );
};

export default ParticleBackground;
