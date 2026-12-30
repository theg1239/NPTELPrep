'use client';

import { motion } from 'framer-motion';

const SpaceLoader = ({ size = 100 }) => {
  const orbitVariants = {
    animate: {
      rotate: 360,
      transition: {
        duration: 8,
        repeat: Infinity,
        ease: 'linear' as const,
      },
    },
  };

  const planetVariants = {
    animate: {
      scale: [1, 1.2, 1],
      transition: {
        duration: 2,
        repeat: Infinity,
        ease: 'easeInOut' as const,
      },
    },
  };

  const starVariants = {
    animate: {
      opacity: [0.2, 1, 0.2],
      scale: [0.8, 1, 0.8],
      transition: {
        duration: 3,
        repeat: Infinity,
        ease: 'easeInOut' as const,
      },
    },
  };

  return (
    <div className="relative" style={{ width: size, height: size }}>
      {[...Array(20)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full bg-white"
          style={{
            width: (((i * 37) % 101) / 101) * 2 + 1,
            height: (((i * 59) % 97) / 97) * 2 + 1,
            top: `${(((i * 13) % 17) / 17) * 100}%`,
            left: `${(((i * 13) % 17) / 17) * 100}%`,
          }}
          variants={starVariants}
          animate="animate"
        />
      ))}

      {[0.7, 0.85, 1].map((scale, index) => (
        <motion.div
          key={index}
          className="absolute rounded-full border border-blue-500"
          style={{
            width: size * scale,
            height: size * scale,
            top: `${(1 - scale) * 50}%`,
            left: `${(1 - scale) * 50}%`,
          }}
          variants={orbitVariants}
          animate="animate"
        >
          <motion.div
            className="absolute rounded-full bg-blue-400"
            style={{
              width: size * 0.1,
              height: size * 0.1,
              top: -size * 0.05,
              left: size * scale * 0.5 - size * 0.05,
            }}
            variants={planetVariants}
            animate="animate"
          />
        </motion.div>
      ))}

      <motion.div
        className="absolute rounded-full bg-gradient-to-r from-yellow-400 to-orange-500"
        style={{
          width: size * 0.2,
          height: size * 0.2,
          top: size * 0.4,
          left: size * 0.4,
        }}
        animate={{
          boxShadow: [
            '0 0 20px rgba(255, 165, 0, 0.5)',
            '0 0 40px rgba(255, 165, 0, 0.7)',
            '0 0 20px rgba(255, 165, 0, 0.5)',
          ],
        }}
        transition={{
          duration: 2,
          repeat: Infinity,
          ease: 'easeInOut' as const,
        }}
      />
    </div>
  );
};

export default SpaceLoader;
