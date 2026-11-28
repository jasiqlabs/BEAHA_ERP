import {Body,Controller,Get,Header,HttpCode,Inject,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {PayrollReviewService} from './payroll-review-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('attendance/payroll')
export class PayrollReviewController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(PayrollReviewService) private readonly service:PayrollReviewService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Get('branches') @Header('Cache-Control','no-store')
 branches(@Req() req:Request,@Query() q:unknown){return this.service.branches(this.read(req),q);}
 @Get() @Header('Cache-Control','no-store')
 list(@Req() req:Request,@Query() q:unknown){return this.service.list(this.read(req),q);}
 @Post('review') @HttpCode(200) @Header('Cache-Control','no-store')
 review(@Req() req:Request,@Body() body:unknown){return this.service.review(this.write(req),body);}
}
