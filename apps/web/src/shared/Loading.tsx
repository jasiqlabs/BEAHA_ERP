import type {ReactNode} from 'react';
import './loading.css';

/** Presentation only: callers remain the authority for request state and disabled controls. */
function Spinner(){return <span className="loading-spinner" aria-hidden="true"/>;}

export function LoadingState({message='Loading… Please wait.',className=''}:{message?:string;className?:string}){
 return <div className={['loading-state',className].filter(Boolean).join(' ')} role="status"><Spinner/><span>{message}</span></div>;
}

export function LoadingLabel({active,children}:{active:boolean;children:ReactNode}){
 return <span className="loading-label">{active&&<Spinner/>}<span>{children}</span></span>;
}
