import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {EmployeeService} from './employee-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('employees')
export class EmployeeController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(EmployeeService) private readonly service:EmployeeService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Get() @Header('Cache-Control','no-store')
 list(@Req() req:Request,@Query() q:unknown){return this.service.list(this.read(req),q);}
 @Post() @HttpCode(201) @Header('Cache-Control','no-store')
 create(@Req() req:Request,@Body() body:unknown){return this.service.create(this.write(req),body);}
 @Get('branches') @Header('Cache-Control','no-store')
 branches(@Req() req:Request,@Query() q:unknown){return this.service.branches(this.read(req),q);}
 @Get('accounts') @Header('Cache-Control','no-store')
 accounts(@Req() req:Request,@Query() q:unknown){return this.service.accounts(this.read(req),q);}
 @Get('operations/:key') @Header('Cache-Control','no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){return this.service.operation(this.read(req),key,q);}
 @Get('portal') @Header('Cache-Control','no-store')
 portal(@Req() req:Request){return this.service.portal(this.read(req));}
 @Get('options') @Header('Cache-Control','no-store')
 options(@Req() req:Request,@Query() q:unknown){return this.service.options(this.read(req),q);}
 @Get(':id/history') @Header('Cache-Control','no-store')
 history(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.service.history(this.read(req),id,q);}
 @Post(':id/status') @HttpCode(200) @Header('Cache-Control','no-store')
 status(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.status(this.write(req),id,body);}
 @Get(':id') @Header('Cache-Control','no-store')
 detail(@Req() req:Request,@Param('id') id:string){return this.service.detail(this.read(req),id);}
 @Patch(':id') @HttpCode(200) @Header('Cache-Control','no-store')
 edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.edit(this.write(req),id,body);}
}
