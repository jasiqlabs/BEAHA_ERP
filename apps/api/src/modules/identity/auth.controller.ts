import { Body, Controller, Get, Header, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { IdentityAuthService } from './auth-service.ts';
import type {PolicyStreamResponse} from './policy-streams.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import { requireBody, requireOrigin, sourceAddress } from './otp-policy.ts';
import { browserCookie, sessionCookie, activeMeRequest, SESSION_MAX_SECONDS } from './session-policy.ts';

type Request = {headers:Record<string,string|string[]|undefined>;socket:{remoteAddress?:string};ip?:string};
type Response = {setHeader(name:string,value:string):void};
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
    const result=await this.auth.verify(b.flowRef,b.code,this.source(req),browserCookie(req.headers));
    res.setHeader('Set-Cookie',sessionCookie(result.token,SESSION_MAX_SECONDS));
    return {user:result.user,csrfToken:result.csrfToken};
  }
  @Get('me') @Header('Cache-Control','no-store') me(@Req() req:Request){return this.auth.me(browserCookie(req.headers),activeMeRequest(req.headers));}
  @Get('policy-events')
  async policyEvents(@Req() req:Request,@Res() res:PolicyStreamResponse){
    // Same-origin private stream; no query parameters, access tokens or data.
    if(req.headers['sec-fetch-site']!=='same-origin'){res.setHeader('Cache-Control','no-store');throw new ApiFault(403,{code:'ACCESS_DENIED',message:'Live updates are unavailable. Refresh the page.'});}
    await this.auth.openPolicyStream(browserCookie(req.headers),res);
  }
  @Post('logout') @HttpCode(204) @Header('Cache-Control','no-store')
  async logout(@Req() req:Request,@Body() body:unknown,@Res({passthrough:true}) res:Response){
    this.check(req);requireBody(body,[]);await this.auth.logout(browserCookie(req.headers),req.headers['x-csrf-token']);res.setHeader('Set-Cookie',sessionCookie('',0));
  }
}
