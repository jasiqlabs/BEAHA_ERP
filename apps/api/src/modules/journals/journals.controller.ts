import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {accounts,accountDetail,saveAccount,accountOptions,branchOptions,journals,journalDetail,saveJournal,journalOperation,postJournal,journalHistory} from './journal-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('journals')
export class JournalsController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService){}
 @Get('accounts') @Header('Cache-Control','private, no-store')
 accounts(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['journals.accounts.view'],interactive:true},(tx,a)=>accounts(tx,a,raw));}
 @Get('accounts/:id') @Header('Cache-Control','private, no-store')
 account(@Req() req:Request,@Param('id') ref:string){return this.auth.authorize(browserCookie(req.headers),{actions:['journals.accounts.view'],interactive:true},(tx,a)=>accountDetail(tx,a,ref));}
 @Get('options/accounts') @Header('Cache-Control','private, no-store')
 accountOptions(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['journals.view','journals.accounts.lookup'],interactive:true},(tx,a)=>accountOptions(tx,a,raw));}
 @Get('options/branches') @Header('Cache-Control','private, no-store')
 branches(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['journals.view'],interactive:true},(tx,a)=>branchOptions(tx,a,raw));}
 @Get('operations/:key') @Header('Cache-Control','private, no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:[],interactive:true},(tx,a)=>journalOperation(tx,a,key,raw));}
 @Get() @Header('Cache-Control','private, no-store')
 list(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['journals.view'],interactive:true},(tx,a)=>journals(tx,a,raw));}
 @Get(':id/history') @Header('Cache-Control','private, no-store')
 history(@Req() req:Request,@Param('id') ref:string,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['journals.view','journals.history'],interactive:true},(tx,a)=>journalHistory(tx,a,ref,raw));}
 @Get(':id') @Header('Cache-Control','private, no-store')
 detail(@Req() req:Request,@Param('id') ref:string){return this.auth.authorize(browserCookie(req.headers),{actions:['journals.view'],interactive:true},(tx,a)=>journalDetail(tx,a,ref));}
 private origin(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);}
 @Post('accounts') @HttpCode(200) @Header('Cache-Control','private, no-store')
 createAccount(@Req() req:Request,@Body() raw:unknown){this.origin(req);return this.auth.authorize(browserCookie(req.headers),{actions:['journals.accounts.view','journals.accounts.create'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>saveAccount(tx,a,null,raw));}
 @Patch('accounts/:id') @HttpCode(200) @Header('Cache-Control','private, no-store')
 editAccount(@Req() req:Request,@Param('id') ref:string,@Body() raw:unknown){this.origin(req);return this.auth.authorize(browserCookie(req.headers),{actions:['journals.accounts.view'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>saveAccount(tx,a,ref,raw));}
 @Post() @HttpCode(200) @Header('Cache-Control','private, no-store')
 create(@Req() req:Request,@Body() raw:unknown){this.origin(req);return this.auth.authorize(browserCookie(req.headers),{actions:['journals.view','journals.create','journals.accounts.lookup'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>saveJournal(tx,a,null,raw));}
 @Patch(':id') @HttpCode(200) @Header('Cache-Control','private, no-store')
 edit(@Req() req:Request,@Param('id') ref:string,@Body() raw:unknown){this.origin(req);return this.auth.authorize(browserCookie(req.headers),{actions:['journals.view','journals.edit','journals.accounts.lookup'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>saveJournal(tx,a,ref,raw));}
 @Post(':id/post') @HttpCode(200) @Header('Cache-Control','private, no-store')
 post(@Req() req:Request,@Param('id') ref:string,@Body() raw:unknown){this.origin(req);return this.auth.authorize(browserCookie(req.headers),{actions:['journals.view','journals.post'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>postJournal(tx,a,ref,raw));}
}
