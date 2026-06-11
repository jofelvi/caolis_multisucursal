'use client';

import { forwardRef, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import Link from 'next/link';

type SafeNavAnchorProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'href'
> & {
  href: string;
  debugLabel?: string;
};

const isInternalPath = (href: string) => href.startsWith('/');

export const SafeNavAnchor = forwardRef<HTMLAnchorElement, SafeNavAnchorProps>(
  function SafeNavAnchor(
    { href, onClick, target, rel, debugLabel, ...props },
    ref,
  ) {
    // Si viene target="_blank" o externo, lo arrojamos como <a> normal
    if (target && target !== '_self') {
      return (
        <a
          ref={ref}
          href={href}
          onClick={onClick}
          rel={target === '_blank' ? rel ?? 'noopener noreferrer' : rel}
          target={target}
          {...props}
        />
      );
    }

    if (!isInternalPath(href)) {
      return (
        <a ref={ref} href={href} onClick={onClick} rel={rel} {...props} />
      );
    }

    // Para rutas internas SPA en App Router, usamos <Link> oficial de next para prevenir locks
    return (
      <Link
        ref={ref}
        href={href}
        onClick={onClick}
        prefetch={true}
        {...props}
      />
    );
  },
);
