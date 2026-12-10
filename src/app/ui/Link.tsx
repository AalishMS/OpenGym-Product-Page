import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { hrefOf, navigate } from '../lib/router';

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
}

/** An in-app link: a real anchor (opens in a new tab, copies as a URL) that navigates without a page load. */
export function Link({ to, onClick, ...rest }: LinkProps) {
  const follow = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void navigate(to);
  };
  return <a href={hrefOf(to)} onClick={follow} {...rest} />;
}
