import {Controller,Get,Header,Inject,Param,Query,Req} from '@nestjs/common';
import {browserCookie} from '../identity/public.ts';
import {ReportService} from './report-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller()
export class ReportsController{
 constructor(@Inject(ReportService) private readonly reports:ReportService){}
 @Get('reports/catalog') @Header('Cache-Control','no-store')
 catalog(@Req() req:Request){return this.reports.catalog(browserCookie(req.headers));}
 @Get('reports/:key/options') @Header('Cache-Control','no-store')
 choices(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){return this.reports.choices(browserCookie(req.headers),key,q);}
 @Get('reports/:key') @Header('Cache-Control','no-store')
 report(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){return this.reports.read(browserCookie(req.headers),key,q);}
 @Get('dashboard') @Header('Cache-Control','no-store')
 dashboard(@Req() req:Request,@Query() q:unknown){return this.reports.dashboard(browserCookie(req.headers),q);}
}
