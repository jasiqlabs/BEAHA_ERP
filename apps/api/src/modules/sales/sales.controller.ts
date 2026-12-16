import {Body,Controller,Get,Header,HttpCode,Inject,Param,Post,Query,Req,StreamableFile} from '@nestjs/common';
import {IdentityAuthService,browserCookie,invalid,requireOrigin} from '../identity/public.ts';
import {SalesCompletionService} from './sales-completion-service.ts';
import {SalesHistoryStore} from './sales-history-store.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('sales')
export class SalesController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(SalesCompletionService) private readonly completion:SalesCompletionService,@Inject(SalesHistoryStore) private readonly history:SalesHistoryStore){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 @Post('complete') @HttpCode(200) @Header('Cache-Control','private, no-store')
 complete(@Req() req:Request,@Body() body:unknown){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return this.completion.complete({...this.read(req),csrf:req.headers['x-csrf-token']},body);}
 @Get('operations/:key') @Header('Cache-Control','private, no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).length!==1||!('action'in q)||q.action!=='sales.pos.complete')throw invalid('action','Choose the original sale operation.');return this.completion.status(this.read(req),key);}
 @Get() @Header('Cache-Control','private, no-store')
 list(@Req() req:Request,@Query() q:unknown){return this.history.list(this.read(req),q);}
 @Get('customer/:id/summary') @Header('Cache-Control','private, no-store')
 customerSummary(@Req() req:Request,@Param('id') id:string){return this.history.customerSummary(this.read(req),id);}
 @Get('customer/:id/products') @Header('Cache-Control','private, no-store')
 customerProducts(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.history.customerProducts(this.read(req),id,q);}
 @Get(':id/invoice.pdf') @Header('Cache-Control','private, no-store') @Header('X-Content-Type-Options','nosniff')
 async invoicePdf(@Req() req:Request,@Param('id') id:string){return new StreamableFile(await this.history.print(this.read(req),id),{type:'application/pdf',disposition:'attachment; filename="invoice.pdf"'});}
 @Get(':id/receipts/:ref.pdf') @Header('Cache-Control','private, no-store') @Header('X-Content-Type-Options','nosniff')
 async receiptPdf(@Req() req:Request,@Param('id') id:string,@Param('ref') ref:string){return new StreamableFile(await this.history.print(this.read(req),id,ref),{type:'application/pdf',disposition:'attachment; filename="receipt.pdf"'});}
 @Get(':id/receipts') @Header('Cache-Control','private, no-store')
 receipts(@Req() req:Request,@Param('id') id:string){return this.history.receipts(this.read(req),id);}
 @Get(':id') @Header('Cache-Control','private, no-store')
 invoice(@Req() req:Request,@Param('id') id:string){return this.history.invoice(this.read(req),id);}
}
