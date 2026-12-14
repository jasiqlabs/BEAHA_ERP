import type {ReactNode} from 'react';
import './form-layout.css';

export type FormSize='compact'|'standard'|'wide';

/** Presentation only. The feature owns form state, validation, authorization and submission.
 * Use embedded only within an existing workspace main; no nested main or form elements. */
export function FormPage({size='standard',embedded=false,className='',children}:{size?:FormSize;embedded?:boolean;className?:string;children:ReactNode}){
 const classes=['centered-form-page','centered-form-'+size,className].filter(Boolean).join(' ');
 return embedded?<div className={classes}>{children}</div>:<main className={'workspace-content enterprise-admin '+classes}>{children}</main>;
}

/** A common surface for existing controls, feedback and action footer. Never creates a form. */
export function FormPanel({children}:{children:ReactNode}){
 return <div className="workspace-card centered-form-panel">{children}</div>;
}
