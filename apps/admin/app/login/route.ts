import {NextRequest,NextResponse} from 'next/server';
export function GET(request:NextRequest){const u=request.nextUrl.clone();u.pathname='/sign-in';return NextResponse.redirect(u);}
