'use client';

import Link from 'next/link';
import {useId,useRef, useState} from 'react';

type MenuLink = {href: string; label: string};
type MenuCategory = {id:string;name:string};

export function SiteMenu({links,categories}: {links: MenuLink[];categories:MenuCategory[]}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const menuId=useId();
  const [open, setOpen] = useState(false);

  function closeMenu() { if(dialog.current?.open)dialog.current.close();setOpen(false); }

  return <>
    <button type="button" className="site-menu__trigger" aria-label="فتح قائمة الموقع"
      aria-controls={menuId} aria-expanded={open}
      onClick={() => { if(!dialog.current?.open){dialog.current?.showModal();setOpen(true);} }}>
      <span aria-hidden="true">☰</span>
    </button>
    <dialog id={menuId} ref={dialog} className="site-menu__dialog" aria-labelledby="site-menu-title"
      onClose={() => setOpen(false)}
      onCancel={() => setOpen(false)}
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
        {categories.length>0&&<details className="site-menu__group"><summary>التصنيفات العلمية</summary>
          <div className="site-menu__children">{categories.map(category=><Link key={category.id} href={`/search?category=${encodeURIComponent(category.id)}`} onClick={closeMenu}>{category.name}</Link>)}</div>
        </details>}
      </nav>
    </dialog>
  </>;
}
