import {Body,Controller,Get,Header,HttpCode,Inject,Param,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {PayslipService} from './payslip-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('attendance')
export class PayslipController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(PayslipService) private readonly service:PayslipService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Post('payroll/issue') @HttpCode(200) @Header('Cache-Control','no-store')
 issue(@Req() req:Request,@Body() body:unknown){return this.service.issue(this.write(req),body);}
 @Get('payroll/issue/operations/:key') @Header('Cache-Control','no-store')
 operation(@Req() req:Request,@Param('key') key:string){return this.service.operation(this.read(req),key);}
 @Get('payroll/payslips') @Header('Cache-Control','no-store')
 list(@Req() req:Request,@Query() q:unknown){return this.service.list(this.read(req),q);}
 @Get('payroll/payslips/:id') @Header('Cache-Control','no-store')
 detail(@Req() req:Request,@Param('id') ref:string){return this.service.detail(this.read(req),ref);}
 @Get('me/payslips') @Header('Cache-Control','no-store')
 own(@Req() req:Request,@Query() q:unknown){return this.service.own(this.read(req),q);}
 @Get('me/payslips/:id') @Header('Cache-Control','no-store')
 ownDetail(@Req() req:Request,@Param('id') ref:string){return this.service.ownDetail(this.read(req),ref);}
}
