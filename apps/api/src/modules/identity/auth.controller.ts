import { Body, Controller, Get, Header, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { IdentityAuthService } from './auth-service.ts';
import { requireBody, requireOrigin, sourceAddress } from './otp-policy.ts';

type Request = {headers:Record<string,string|string[]|undefined>;socket:{remoteAddress?:string};ip?:string};
type Response = {setHeader(name:string,value:string):void};
const COOKIE='__Host-beaha_session';
function cookie(req:Request):string|undefined{
  const header=req.headers.cookie;
  if(typeof header!=='string'||header.length>8192)return;
  const matches=header.split(';').map(v=>v.trim()).filter(v=>v.startsWith(COOKIE+'='));
  if(matches.length!==1)return;
  const token=matches[0].slice(COOKIE.length+1);
  return /^[A-Za-z0-9_-]{43}$/.test(token)?token:undefined;
}
function sessionCookie(token:string,maxAge:number){return COOKIE+'='+token+'; Path=/; Max-Age='+maxAge+'; HttpOnly; Secure; SameSite=Lax';}
@Controller('auth')
export class AuthController{
  constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService){}
  private check(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);}
  private source(req:Request){return sourceAddress(req.ip??req.socket.remoteAddress);}
  @Post('otp/request') @HttpCode(202) @Header('Cache-Control','no-store')
  request(@Req() req:Request,@Body() body:unknown){this.check(req);const b=requireBody(body,['mobile']);return this.auth.request(b.mobile,this.source(req));}
  @Post('otp/resend') @HttpCode(202) @Header('Cache-Control','no-store')
  resend(@Req() req:Request,@Body() body:unknown){this.check(req);const b=requireBody(body,['flowRef']);return this.auth.resend(b.flowRef,this.source(req));}
  @Post('otp/verify') @HttpCode(200) @Header('Cache-Control','no-store')
  async verify(@Req() req:Request,@Body() body:unknown,@Res({passthrough:true}) res:Response){
    this.check(req);const b=requireBody(body,['flowRef','code']);
    const result=await this.auth.verify(b.flowRef,b.code,this.source(req),cookie(req));
    res.setHeader('Set-Cookie',sessionCookie(result.token,28800));
    return {user:result.user,csrfToken:result.csrfToken};
  }
  @Get('me') @Header('Cache-Control','no-store') me(@Req() req:Request){return this.auth.me(cookie(req));}
  @Post('logout') @HttpCode(204) @Header('Cache-Control','no-store')
  async logout(@Req() req:Request,@Body() body:unknown,@Res({passthrough:true}) res:Response){
    this.check(req);requireBody(body,[]);await this.auth.logout(cookie(req),req.headers['x-csrf-token']);res.setHeader('Set-Cookie',sessionCookie('',0));
  }
}
