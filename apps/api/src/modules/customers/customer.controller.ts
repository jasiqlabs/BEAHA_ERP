import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req,Res} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {CustomerService} from './customer-service.ts';
type Request={headers:Record<string,string|string[]|undefined>;ip?:string;socket:{remoteAddress?:string}};
type JsonResponse={status:(code:number)=>JsonResponse;json:(value:unknown)=>unknown};
@Controller('customers')
export class CustomerController{
  constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(CustomerService) private readonly service:CustomerService){}
  private read(req:Request){return {token:browserCookie(req.headers)};}
  private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
  @Get() @Header('Cache-Control','private, no-store')
  list(@Req() req:Request,@Query() q:unknown){return this.service.list(this.read(req),q);}
  @Get('lookup') @Header('Cache-Control','private, no-store')
  async lookup(@Req() req:Request,@Query() q:unknown,@Res() res:JsonResponse){
    // Explicit JSON null for a missing exact match; Nest's default nil reply would be empty.
    const result=await this.service.lookup(this.read(req),q,req.ip??req.socket.remoteAddress);
    res.status(200).json(result);
  }
  @Post() @HttpCode(200) @Header('Cache-Control','private, no-store')
  create(@Req() req:Request,@Body() body:unknown){return this.service.create(this.write(req),body);}
  @Get('operations/:key') @Header('Cache-Control','private, no-store')
  operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){return this.service.operationStatus(this.read(req),key,q);}
  @Get(':id') @Header('Cache-Control','private, no-store')
  detail(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.service.detail(this.read(req),id,q);}
  @Patch(':id') @Header('Cache-Control','private, no-store')
  edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.edit(this.write(req),id,body);}
  @Post(':id/correct-mobile') @HttpCode(200) @Header('Cache-Control','private, no-store')
  correct(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.correctMobile(this.write(req),id,body);}
}
