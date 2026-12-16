// Browser build. All imports are bundled; nothing is loaded from a CDN.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { animate } from 'motion/mini';
import { stagger, hover } from 'motion';

gsap.registerPlugin(ScrollTrigger, MotionPathPlugin);
export { gsap, ScrollTrigger, MotionPathPlugin, animate, stagger, hover };
