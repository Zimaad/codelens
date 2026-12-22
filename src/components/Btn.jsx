import { Link } from 'react-router-dom';

/** The fill grows from wherever the pointer came in. */
const aim = (event) => {
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--x', `${event.clientX - box.left}px`);
  event.currentTarget.style.setProperty('--y', `${event.clientY - box.top}px`);
};

export default function Btn({ to, href, className = '', children, ...rest }) {
  const props = { className: `btn ${className}`, onPointerEnter: aim, ...rest };
  if (to) return <Link to={to} {...props}>{children}</Link>;
  if (href) return <a href={href} target="_blank" rel="noreferrer" {...props}>{children}</a>;
  return <button type="button" {...props}>{children}</button>;
}
