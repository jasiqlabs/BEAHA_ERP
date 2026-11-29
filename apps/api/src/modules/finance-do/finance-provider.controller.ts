import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {FinanceProviderService} from './finance-provider-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
/** Standalone draft master only. No lender activation or finance transaction route. */
@Controller('finance-do')
export class FinanceProviderController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(FinanceProviderService) private readonly service:FinanceProviderService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Get('providers') @Header('Cache-Control','private, no-store') list(@Req() req:Request,@Query() query:unknown){return this.service.list(this.read(req),query);}
 @Get('providers/:id') @Header('Cache-Control','private, no-store') detail(@Req() req:Request,@Param('id') id:string){return this.service.detail(this.read(req),id);}
 @Post('providers') @HttpCode(200) @Header('Cache-Control','private, no-store') create(@Req() req:Request,@Body() body:unknown){return this.service.create(this.write(req),body);}
 @Patch('providers/:id') @Header('Cache-Control','private, no-store') edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.edit(this.write(req),id,body);}
 @Post('providers/:id/copy-format') @HttpCode(200) @Header('Cache-Control','private, no-store') copy(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.copyFormat(this.write(req),id,body);}
 @Post('providers/:id/availability') @HttpCode(200) @Header('Cache-Control','private, no-store') availability(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.availability(this.write(req),id,body);}
 @Post('providers/:id/test-format') @HttpCode(200) @Header('Cache-Control','private, no-store') testFormat(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.testFormat(this.write(req),id,body);}
 @Get('operations/:key') @Header('Cache-Control','private, no-store') operation(@Req() req:Request,@Param('key') key:string){return this.service.operation(this.read(req),key);}
}
