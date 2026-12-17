import {Body,Controller,Get,Header,HttpCode,Inject,Param,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {WalletHistory} from './wallet-history.ts';
import {WalletService} from './wallet-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
const read=(req:Request)=>({token:browserCookie(req.headers)});
@Controller('wallet')
export class WalletController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(WalletService) private readonly service:WalletService,@Inject(WalletHistory) private readonly history:WalletHistory){}
 @Get('credit-directory') @Header('Cache-Control','private, no-store') directory(@Req() req:Request,@Query() q:unknown){return this.history.directory(read(req),q);}
 @Get('history-branches') @Header('Cache-Control','private, no-store') branches(@Req() req:Request,@Query() q:unknown){return this.history.branches(read(req),q);}
 @Get('customers/:id/entries') @Header('Cache-Control','private, no-store') entries(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.history.entries(read(req),id,q);}
 @Get('customers/:id/balance') @Header('Cache-Control','private, no-store') balance(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.service.balance(read(req),id,q);}
 @Post('customers/:id/credit') @HttpCode(200) @Header('Cache-Control','private, no-store') credit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return this.service.credit({...read(req),csrf:req.headers['x-csrf-token']},id,body);}
 @Get('operations/:key') @Header('Cache-Control','private, no-store') operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){return this.service.operation(read(req),key,q);}
}
