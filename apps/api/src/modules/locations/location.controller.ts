import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Put,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {LocationService} from './location-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('locations')
export class LocationController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(LocationService) private readonly service:LocationService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Get() @Header('Cache-Control','no-store')
 list(@Req() req:Request,@Query() q:unknown){return this.service.list(this.read(req),q);}
 @Post() @HttpCode(201) @Header('Cache-Control','no-store')
 create(@Req() req:Request,@Body() body:unknown){return this.service.create(this.write(req),body);}
 @Get('registrations') @Header('Cache-Control','no-store')
 registrations(@Req() req:Request,@Query() q:unknown){return this.service.registrations(this.read(req),q);}
 @Post('registrations') @HttpCode(201) @Header('Cache-Control','no-store')
 createRegistration(@Req() req:Request,@Body() body:unknown){return this.service.saveRegistration(this.write(req),body);}
 @Get('registrations/:id') @Header('Cache-Control','no-store')
 registration(@Req() req:Request,@Param('id') id:string){return this.service.registration(this.read(req),id);}
 @Patch('registrations/:id') @HttpCode(200) @Header('Cache-Control','no-store')
 editRegistration(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.saveRegistration(this.write(req),body,id);}
 @Get('operations/:key') @Header('Cache-Control','no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){return this.service.operation(this.read(req),key,q);}
 @Get(':id') @Header('Cache-Control','no-store')
 detail(@Req() req:Request,@Param('id') id:string){return this.service.detail(this.read(req),id);}
 @Patch(':id') @HttpCode(200) @Header('Cache-Control','no-store')
 edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.edit(this.write(req),id,body);}
 @Post(':id/status') @HttpCode(200) @Header('Cache-Control','no-store')
 status(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.status(this.write(req),id,body);}
 @Get(':id/history') @Header('Cache-Control','no-store')
 history(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.service.history(this.read(req),id,q);}
 @Get(':id/associations') @Header('Cache-Control','no-store')
 associations(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.service.associations(this.read(req),id,q);}
 @Put(':id/associations/:otherId') @HttpCode(200) @Header('Cache-Control','no-store')
 setAssociation(@Req() req:Request,@Param('id') id:string,@Param('otherId') otherId:string,@Body() body:unknown){return this.service.setAssociation(this.write(req),id,otherId,body);}
 @Put(':id/registration') @HttpCode(200) @Header('Cache-Control','no-store')
 link(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.link(this.write(req),id,body);}
}

@Controller()
export class LocationScopeController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(LocationService) private readonly service:LocationService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Get('users/:id/locations') @Header('Cache-Control','no-store')
 grants(@Req() req:Request,@Param('id') id:string){return this.service.grants(this.read(req),id);}
 @Put('users/:id/locations') @HttpCode(200) @Header('Cache-Control','no-store')
 save(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.saveGrants(this.write(req),id,body);}
 @Get('context/options') @Header('Cache-Control','no-store')
 context(@Req() req:Request,@Query() q:unknown){return this.service.context(this.read(req),q);}
 @Get('context/authorized-report-locations') @Header('Cache-Control','no-store')
 reports(@Req() req:Request,@Query() q:unknown){return this.service.context(this.read(req),q,true);}
}
