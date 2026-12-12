"use client";
import {useState} from 'react';
export function PasswordField({fresh=false}:{fresh?:boolean}) {const [show,setShow]=useState(false);return <div><label>كلمة المرور<input name="password" type={show?'text':'password'} autoComplete={fresh?'new-password':'current-password'} required minLength={fresh?12:1} maxLength={128}/></label><button type="button" onClick={()=>setShow(!show)}>{show?'إخفاء':'إظهار'} كلمة المرور</button></div>;}
