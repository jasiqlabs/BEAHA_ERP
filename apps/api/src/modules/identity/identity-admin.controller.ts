import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService} from './auth-service.ts';
import {IdentityAdminService} from './identity-admin-service.ts';
import {browserCookie} from './session-policy.ts';
import {requireOrigin} from './otp-policy.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('identity')
export class IdentityAdminController{
  constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(IdentityAdminService) private readonly admin:IdentityAdminService){}
  private read(req:Request){return {token:browserCookie(req.headers)};}
  private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
  @Get('employee-portal-review') @Header('Cache-Control','no-store')
  portalReview(@Req() req:Request,@Query() q:unknown){return this.admin.portalReview(this.read(req),q);}
  @Get('users') @Header('Cache-Control','no-store')
  users(@Req() req:Request,@Query() q:unknown){return this.admin.users(this.read(req),q);}
  @Get('role-options') @Header('Cache-Control','no-store')
  options(@Req() req:Request,@Query() q:unknown){return this.admin.options(this.read(req),q);}
  @Get('users/:id') @Header('Cache-Control','no-store')
  user(@Req() req:Request,@Param('id') id:string){return this.admin.user(this.read(req),id);}
  @Post('users') @HttpCode(201) @Header('Cache-Control','no-store')
  create(@Req() req:Request,@Body() body:unknown){return this.admin.createUser(this.write(req),body);}
  @Patch('users/:id') @HttpCode(200) @Header('Cache-Control','no-store')
  edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.admin.editUser(this.write(req),id,body);}
  @Post('users/:id/status') @HttpCode(200) @Header('Cache-Control','no-store')
  status(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.admin.userStatus(this.write(req),id,body);}
  @Get('users/:id/history') @Header('Cache-Control','no-store')
  history(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.admin.userHistory(this.read(req),id,q);}
  @Get('roles') @Header('Cache-Control','no-store')
  roles(@Req() req:Request,@Query() q:unknown){return this.admin.roles(this.read(req),q);}
  @Get('actions') @Header('Cache-Control','no-store')
  actions(@Req() req:Request){return this.admin.actions(this.read(req));}
  @Get('roles/:id') @Header('Cache-Control','no-store')
  role(@Req() req:Request,@Param('id') id:string){return this.admin.role(this.read(req),id);}
  @Post('roles') @HttpCode(201) @Header('Cache-Control','no-store')
  createRole(@Req() req:Request,@Body() body:unknown){return this.admin.createRole(this.write(req),body);}
  @Patch('roles/:id') @HttpCode(200) @Header('Cache-Control','no-store')
  editRole(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.admin.editRole(this.write(req),id,body);}
  @Post('roles/:id/status') @HttpCode(200) @Header('Cache-Control','no-store')
  roleStatus(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.admin.roleStatus(this.write(req),id,body);}
  @Get('roles/:id/users') @Header('Cache-Control','no-store')
  roleUsers(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.admin.roleUsers(this.read(req),id,q);}
  @Get('roles/:id/history') @Header('Cache-Control','no-store')
  roleHistory(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.admin.roleHistory(this.read(req),id,q);}
  @Get('operations/:key') @Header('Cache-Control','no-store')
  operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){return this.admin.operation(this.read(req),key,q);}
}
