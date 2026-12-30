'use client';

import { motion, type MotionProps } from 'framer-motion';
import React from 'react';

interface MotionDivWrapperProps extends MotionProps {
  children: React.ReactNode;
  className?: string;
}

const MotionDivWrapper: React.FC<MotionDivWrapperProps> = ({ children, className, ...rest }) => (
  <motion.div className={className} {...rest}>
    {children}
  </motion.div>
);

export default MotionDivWrapper;
