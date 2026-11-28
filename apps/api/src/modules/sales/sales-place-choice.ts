/** Safe selection only from the current protected document rule. */
export type SalePlaceOption={code:string;label:string};
export class SalePlaceRequired extends Error{
 constructor(readonly options:readonly SalePlaceOption[]){super('Choose an applicable verified place of supply.');}
}
