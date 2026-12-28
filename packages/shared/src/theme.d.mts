export type VisualTheme={primary:string;accent:string;surface:string;background:string;text:string;muted:string;font:'system'|'serif';radius:'soft'|'rounded'|'sharp';announcement_style:'card'|'bar'|'minimal'};
export const defaultVisualTheme:Readonly<VisualTheme>;
export function contrastRatio(a:string,b:string):number;
export function readableText(preferred:string,background:string):string;
export function parseVisualTheme(input:unknown):VisualTheme;
export function lightThemeStyles(theme:VisualTheme):Record<string,string>;
