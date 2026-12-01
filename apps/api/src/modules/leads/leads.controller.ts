import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {changeLead,leadEmployeeOptions,leadBranchOptions,leadAssigneeOptions,createLead,leadDetail,leadHistory,leadOperationStatus,leadProductOptions,listLeads} from './lead-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('leads')
export class LeadsController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService){}
 @Get() @Header('Cache-Control','private, no-store')
 list(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['leads.view'],interactive:true},(tx,a)=>listLeads(tx,a,raw));}
 @Get('options/products') @Header('Cache-Control','private, no-store')
 products(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['leads.view'],interactive:true},(tx,a)=>leadProductOptions(tx,a,raw));}
 @Get('operations/:key') @Header('Cache-Control','private, no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['leads.view'],interactive:true},(tx,a)=>leadOperationStatus(tx,a,key,raw));}
 @Get(':id/history') @Header('Cache-Control','private, no-store')
 history(@Req() req:Request,@Param('id') ref:string,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['leads.view','leads.history'],interactive:true},(tx,a)=>leadHistory(tx,a,ref,raw));}
 @Get(':id') @Header('Cache-Control','private, no-store')
 detail(@Req() req:Request,@Param('id') ref:string){return this.auth.authorize(browserCookie(req.headers),{actions:['leads.view'],interactive:true},(tx,a)=>leadDetail(tx,a,ref));}
 @Post() @HttpCode(200) @Header('Cache-Control','private, no-store')
 create(@Req() req:Request,@Body() raw:unknown){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return this.auth.authorize(browserCookie(req.headers),{actions:['leads.view','leads.create'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>createLead(tx,a,raw));}

 @Get('options/employees') @Header('Cache-Control','private, no-store')
 employees(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['leads.view','leads.assign'],interactive:true},(tx,a)=>leadEmployeeOptions(tx,a,raw));}
 @Post(':id/assign') @HttpCode(200) @Header('Cache-Control','private, no-store')
 assign(@Req() req:Request,@Param('id') ref:string,@Body() raw:unknown){return this.change(req,ref,'leads.assign',raw);}
 @Post(':id/follow-up') @HttpCode(200) @Header('Cache-Control','private, no-store')
 followup(@Req() req:Request,@Param('id') ref:string,@Body() raw:unknown){return this.change(req,ref,'leads.followup',raw);}
 @Post(':id/status') @HttpCode(200) @Header('Cache-Control','private, no-store')
 status(@Req() req:Request,@Param('id') ref:string,@Body() raw:unknown){return this.change(req,ref,'leads.status',raw);}
 @Get('options/branches') @Header('Cache-Control','private, no-store')
 branches(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['leads.view'],interactive:true},(tx,a)=>leadBranchOptions(tx,a,raw));}
 @Get('options/assignees') @Header('Cache-Control','private, no-store')
 assignees(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['leads.view'],interactive:true},(tx,a)=>leadAssigneeOptions(tx,a,raw));}
 @Patch(':id') @HttpCode(200) @Header('Cache-Control','private, no-store')
 edit(@Req() req:Request,@Param('id') ref:string,@Body() raw:unknown){return this.change(req,ref,'leads.edit',raw);}
 private change(req:Request,ref:string,action:'leads.assign'|'leads.followup'|'leads.status'|'leads.edit',raw:unknown){
 requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
 return this.auth.authorize(browserCookie(req.headers),{actions:['leads.view',action],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>changeLead(tx,a,ref,action,raw));
 }
}
