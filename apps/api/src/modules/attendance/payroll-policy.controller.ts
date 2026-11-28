import {Body,Controller,Get,Header,HttpCode,Inject,Param,Put,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {PayrollPolicyService} from './payroll-policy-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('attendance/payroll/policy')
export class PayrollPolicyController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(PayrollPolicyService) private readonly service:PayrollPolicyService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Get('branches') @Header('Cache-Control','no-store')
 branches(@Req() req:Request,@Query() q:unknown){return this.service.branches(this.read(req),q);}
 @Get('operations/:key') @Header('Cache-Control','no-store')
 operation(@Req() req:Request,@Param('key') key:string){return this.service.operation(this.read(req),key);}
 @Get(':branchId') @Header('Cache-Control','no-store')
 settings(@Req() req:Request,@Param('branchId') branchId:string,@Query() q:unknown){return this.service.settings(this.read(req),branchId,q);}
 @Put(':branchId') @HttpCode(200) @Header('Cache-Control','no-store')
 save(@Req() req:Request,@Param('branchId') branchId:string,@Query() q:unknown,@Body() body:unknown){return this.service.save(this.write(req),branchId,q,body);}
}
