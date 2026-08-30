import { CSSProperties, ElementType, HTMLAttributes, ReactNode, useEffect, useRef, useState } from 'react';

interface RevealOnScrollProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  children: ReactNode;
  className?: string;
  delay?: number;
  threshold?: number;
  direction?: 'up' | 'left' | 'right';
}

export default function RevealOnScroll({
  as,
  children,
  className = '',
  delay = 0,
  threshold = 0.18,
  direction = 'up',
  style,
  ...rest
}: RevealOnScrollProps) {
  const Component = as ?? 'div';
  const elementRef = useRef<HTMLElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) {
      return;
    }

    if (typeof window === 'undefined') {
      setIsVisible(true);
      return;
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold,
        rootMargin: '0px 0px -8% 0px',
      }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold]);

  const revealStyle = {
    ...style,
    ['--reveal-delay' as string]: `${delay}ms`,
    ['--reveal-x' as string]: direction === 'left' ? '-24px' : direction === 'right' ? '24px' : '0px',
    ['--reveal-y' as string]: direction === 'up' ? '24px' : '0px',
  } as CSSProperties;

  return (
    <Component
      ref={elementRef}
      data-visible={isVisible ? 'true' : 'false'}
      className={`reveal-on-scroll ${className}`.trim()}
      style={revealStyle}
      {...rest}
    >
      {children}
    </Component>
  );
}
