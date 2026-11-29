import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {FinanceProviderService} from './finance-provider-service.ts';
import {FinanceProviderVerificationService} from './finance-provider-verification-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
/** Protected provider configuration, source review and explicitly confirmed enablement. No finance posting route. */
@Controller('finance-do')
export class FinanceProviderController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(FinanceProviderService) private readonly service:FinanceProviderService,@Inject(FinanceProviderVerificationService) private readonly verification:FinanceProviderVerificationService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Get('providers') @Header('Cache-Control','private, no-store') list(@Req() req:Request,@Query() query:unknown){return this.service.list(this.read(req),query);}
 @Get('providers/:id') @Header('Cache-Control','private, no-store') detail(@Req() req:Request,@Param('id') id:string){return this.service.detail(this.read(req),id);}
 @Post('providers') @HttpCode(200) @Header('Cache-Control','private, no-store') create(@Req() req:Request,@Body() body:unknown){return this.service.create(this.write(req),body);}
 @Patch('providers/:id') @Header('Cache-Control','private, no-store') edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.edit(this.write(req),id,body);}
 @Post('providers/:id/copy-format') @HttpCode(200) @Header('Cache-Control','private, no-store') copy(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.copyFormat(this.write(req),id,body);}
 @Post('providers/:id/availability') @HttpCode(200) @Header('Cache-Control','private, no-store') availability(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.availability(this.write(req),id,body);}
 @Post('providers/:id/test-format') @HttpCode(200) @Header('Cache-Control','private, no-store') testFormat(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.testFormat(this.write(req),id,body);}
 @Get('providers/:id/source-review') @Header('Cache-Control','private, no-store') reviewStatus(@Req() req:Request,@Param('id') id:string,@Query('expectedVersion') version:unknown){return this.verification.status(this.read(req),id,version);}
 @Post('providers/:id/source-review') @HttpCode(200) @Header('Cache-Control','private, no-store') verifySource(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.verification.verify(this.write(req),id,body);}
 @Get('providers/:id/source-review/operations/:key') @Header('Cache-Control','private, no-store') sourceOperation(@Req() req:Request,@Param('id') id:string,@Param('key') key:string){return this.verification.operation(this.read(req),id,key);}
 @Post('providers/:id/enable') @HttpCode(200) @Header('Cache-Control','private, no-store') enable(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.enableVerified(this.write(req),id,body);}
 @Get('providers/:id/invoice-email') @Header('Cache-Control','private, no-store') emailDetail(@Req() req:Request,@Param('id') id:string){return this.service.emailDetail(this.read(req),id);}
 @Post('providers/:id/invoice-email') @HttpCode(200) @Header('Cache-Control','private, no-store') emailSave(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.emailSave(this.write(req),id,body);}
 @Get('providers/:id/invoice-email/operations/:key') @Header('Cache-Control','private, no-store') emailOperation(@Req() req:Request,@Param('id') id:string,@Param('key') key:string){return this.service.emailOperation(this.read(req),id,key);}
 @Get('operations/:key') @Header('Cache-Control','private, no-store') operation(@Req() req:Request,@Param('key') key:string){return this.service.operation(this.read(req),key);}
}
