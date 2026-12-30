import React from 'react';

/** The paper queue ticket, notched at both ends. The same shape is used in lists, on the TV and on the public site. */
export const Token: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => <span className={`ticket ${className}`}><span className="sr-only">Token </span>{children}</span>;
