import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin,invalid} from '../identity/public.ts';
import {SalesBillingService} from './sales-billing-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('billing')
export class SalesBillingController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(SalesBillingService) private readonly service:SalesBillingService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Get('series') @Header('Cache-Control','private, no-store') series(@Req() req:Request,@Query() q:unknown){return this.service.list(this.read(req),q);}
 @Post('series') @HttpCode(200) @Header('Cache-Control','private, no-store') create(@Req() req:Request,@Body() body:unknown){return this.service.create(this.write(req),body);}
 @Patch('series/:id') @Header('Cache-Control','private, no-store') edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.edit(this.write(req),id,body);}
 @Get('series-bindings') @Header('Cache-Control','private, no-store') bindings(@Req() req:Request,@Query() q:unknown){return this.service.list(this.read(req),q,true);}
 @Post('series-bindings') @HttpCode(200) @Header('Cache-Control','private, no-store') bind(@Req() req:Request,@Body() body:unknown){return this.service.bind(this.write(req),body,false);}
 @Patch('series-bindings') @Header('Cache-Control','private, no-store') rebind(@Req() req:Request,@Body() body:unknown){return this.service.bind(this.write(req),body,true);}
 @Get('operations/:key') @Header('Cache-Control','private, no-store') operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).length!==1||!('action'in q)||q.action!=='sales.billing.manage')throw invalid('action','Choose the original billing setup operation.');return this.service.operation(this.read(req),key);}
}
