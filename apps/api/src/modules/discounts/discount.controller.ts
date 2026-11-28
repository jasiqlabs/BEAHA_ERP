import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {DiscountUsageRead} from './discount-usage-read.ts';
import {DiscountService} from './discount-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
const read=(req:Request)=>({token:browserCookie(req.headers)});
function write(req:Request,auth:IdentityAuthService){requireOrigin(req.headers.origin,auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...read(req),csrf:req.headers['x-csrf-token']};}
@Controller('discounts')
export class DiscountController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(DiscountService) private readonly service:DiscountService){}
 @Get() @Header('Cache-Control','private, no-store') list(@Req() req:Request,@Query() q:unknown){return this.service.list(read(req),'rule',q);}
 @Get('sku-options') @Header('Cache-Control','private, no-store') skus(@Req() req:Request,@Query() q:unknown){return this.service.options(read(req),'sku',q);}
 @Get('role-options') @Header('Cache-Control','private, no-store') roles(@Req() req:Request,@Query() q:unknown){return this.service.options(read(req),'role',q);}
 @Get('operations/:key') @Header('Cache-Control','private, no-store') operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){return this.service.operation(read(req),key,q);}
 @Get(':id') @Header('Cache-Control','private, no-store') detail(@Req() req:Request,@Param('id') id:string){return this.service.detail(read(req),'rule',id);}
 @Post() @HttpCode(200) @Header('Cache-Control','private, no-store') create(@Req() req:Request,@Body() body:unknown){return this.service.saveRule(write(req,this.auth),null,body);}
 @Patch(':id') @Header('Cache-Control','private, no-store') edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.saveRule(write(req,this.auth),id,body);}
}
@Controller('coupons')
export class CouponController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(DiscountService) private readonly service:DiscountService,@Inject(DiscountUsageRead) private readonly usageRead:DiscountUsageRead){}
 @Get() @Header('Cache-Control','private, no-store') list(@Req() req:Request,@Query() q:unknown){return this.service.list(read(req),'coupon',q);}
 @Get('usage-branches') @Header('Cache-Control','private, no-store') usageBranches(@Req() req:Request,@Query() q:unknown){return this.usageRead.branches(read(req),q);}
 @Get(':id/usage') @Header('Cache-Control','private, no-store') usage(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.usageRead.usage(read(req),id,q);}
 @Get('rule-options') @Header('Cache-Control','private, no-store') rules(@Req() req:Request,@Query() q:unknown){return this.service.options(read(req),'rule',q);}
 @Get(':id') @Header('Cache-Control','private, no-store') detail(@Req() req:Request,@Param('id') id:string){return this.service.detail(read(req),'coupon',id);}
 @Post() @HttpCode(200) @Header('Cache-Control','private, no-store') create(@Req() req:Request,@Body() body:unknown){return this.service.saveCoupon(write(req,this.auth),null,body);}
 @Patch(':id') @Header('Cache-Control','private, no-store') edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.saveCoupon(write(req,this.auth),id,body);}
}
