const paths = {
  dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  message: 'M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.4-3A7.5 7.5 0 1 1 20 11.5Z M9 11.5h7 M9 14.5h4',
  form: 'M13 3H5v18h14v-8 M9 7h3 M9 12h2 M9 17h6 M15 11l5-5-2-2-5 5-.5 2.5z',
  arrow: 'M4 12h15 M13 6l6 6-6 6',
  external: 'M13 4h7v7 M20 4l-9 9 M10 5H5v15h15v-5',
  smile: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M8 14q4 5 8 0 M9 9h.01 M15 9h.01',
  frown: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M8 16q4-5 8 0 M9 9h.01 M15 9h.01',
  neutral: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M8 15h8 M9 9h.01 M15 9h.01',
  logout: 'M10 4H4v16h6 M8 12h13 M17 8l4 4-4 4',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z M15 15l5 5',
  right: 'M9 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
  close: 'M6 6l12 12 M6 18 18 6',
  check: 'M5 12l4 4L19 6',
  lock: 'M6 10h12v11H6z M8 10V7a4 4 0 0 1 8 0v3',
  spark: 'M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M12 11v6 M12 7h.01',
}

export default function Icon({ name, size = 20, className }) {
  return (
    <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}
