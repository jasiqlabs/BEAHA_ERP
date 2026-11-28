import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {TransferService} from './transfer-service.ts';
import {TransferRead} from './transfer-read.ts';
type Request={headers:Record<string,string|string[]|undefined>};
const read=(req:Request)=>({token:browserCookie(req.headers)});
function write(req:Request,auth:IdentityAuthService){requireOrigin(req.headers.origin,auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...read(req),csrf:req.headers['x-csrf-token']};}
@Controller('stock-transfers')
export class StockTransfersController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(TransferService) private readonly service:TransferService,@Inject(TransferRead) private readonly reader:TransferRead){}
 @Get() @Header('Cache-Control','private, no-store') list(@Req() req:Request,@Query() q:unknown){return this.reader.list(read(req),q);}
 @Get('options') @Header('Cache-Control','private, no-store') options(@Req() req:Request,@Query() q:unknown){return this.reader.options(read(req),q);}
 @Get('product-options') @Header('Cache-Control','private, no-store') products(@Req() req:Request,@Query() q:unknown){return this.reader.products(read(req),q);}
 @Get('unit-options') @Header('Cache-Control','private, no-store') units(@Req() req:Request,@Query() q:unknown){return this.reader.units(read(req),q);}
 @Get('operations/:key') @Header('Cache-Control','private, no-store') operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){return this.service.operation(read(req),key,q);}
 @Get(':id/history') @Header('Cache-Control','private, no-store') history(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.reader.history(read(req),id,q);}
 @Get(':id') @Header('Cache-Control','private, no-store') detail(@Req() req:Request,@Param('id') id:string){return this.reader.detail(read(req),id);}
 @Post() @HttpCode(200) @Header('Cache-Control','private, no-store') create(@Req() req:Request,@Body() body:unknown){return this.service.create(write(req,this.auth),body);}
 @Patch(':id') @Header('Cache-Control','private, no-store') edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.edit(write(req,this.auth),id,body);}
 @Post(':id/dispatch') @HttpCode(200) @Header('Cache-Control','private, no-store') dispatch(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.dispatch(write(req,this.auth),id,body);}
 @Post(':id/receive') @HttpCode(200) @Header('Cache-Control','private, no-store') receive(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.receive(write(req,this.auth),id,body);}
}
