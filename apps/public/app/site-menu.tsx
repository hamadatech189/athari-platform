'use client';

import Link from 'next/link';
import {useRef, useState} from 'react';

type MenuLink = {href: string; label: string};

export function SiteMenu({links}: {links: MenuLink[]}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  function closeMenu() { dialog.current?.close(); }

  return <>
    <button type="button" className="site-menu__trigger" aria-label="فتح قائمة الموقع"
      aria-controls="site-menu" aria-expanded={open}
      onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
      <span aria-hidden="true">☰</span>
    </button>
    <dialog id="site-menu" ref={dialog} className="site-menu__dialog" aria-labelledby="site-menu-title"
      onClose={() => setOpen(false)}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeMenu();
      }}>
      <div className="site-menu__heading">
        <h2 id="site-menu-title">تصفح المنصة</h2>
        <button type="button" className="site-menu__close" onClick={closeMenu} aria-label="إغلاق القائمة">×</button>
      </div>
      <nav aria-label="أقسام المنصة" className="site-menu__links">
        {links.map(link => <Link key={link.href} href={link.href} onClick={closeMenu}>{link.label}</Link>)}
      </nav>
    </dialog>
  </>;
}
