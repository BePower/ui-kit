import{n as e}from"./rolldown-runtime-D_-wTCJc.js";import{Cn as t,D as n,E as r,Ht as i,K as a,M as o,Nt as s,O as c,On as l,U as u,V as d,Y as f,x as p}from"./angular-platform-DdgNgPE1.js";var m;function init_vite_plugin_angular_raw_L2hvbWUvcnVubmVyL3dvcmsvdWkta2l0L3VpLWtpdC9wcm9qZWN0cy91aS1raXQvc3JjL2xpYi9jb21wb25lbnRzL3JhZGlvLWdyb3VwL3JhZGlvLWdyb3VwLmh0bWw(){return(init_vite_plugin_angular_raw_L2hvbWUvcnVubmVyL3dvcmsvdWkta2l0L3VpLWtpdC9wcm9qZWN0cy91aS1raXQvc3JjL2xpYi9jb21wb25lbnRzL3JhZGlvLWdyb3VwL3JhZGlvLWdyb3VwLmh0bWw=e((()=>{m=`<fieldset
  [disabled]="isDisabled()"
  [attr.aria-invalid]="hasError() ? 'true' : null"
  [attr.aria-describedby]="hasError() && errorText() ? errorId : null"
>
  <legend class="visually-hidden">{{ ariaLabel() }}</legend>
  <ion-radio-group
    role="radiogroup"
    [attr.aria-label]="ariaLabel()"
    [name]="name()"
    [value]="value()"
    (ionChange)="onIonChange($event)"
    (ionBlur)="onGroupBlur()"
  >
    <ng-content></ng-content>
  </ion-radio-group>
  @if (hasError() && errorText()) {
    <p class="group-error" [id]="errorId" role="alert">{{ errorText() }}</p>
  }
</fieldset>
`})))()}function normalizeRadioValue(e){if(e==null)return null;switch(typeof e){case`string`:return e;case`number`:case`boolean`:case`bigint`:return String(e);default:throw TypeError(`Radio group values must be strings, numbers, booleans, bigints or null.`)}}var h;function init_radio_group_base(){return(init_radio_group_base=e((()=>{l(),r(),h=class RadioGroupBase{ariaLabel=n.required();disabled=n(!1,{transform:p});invalid=n(!1,{transform:p});errorText=n();value=c(null);formDisabled=i(!1);onChange=()=>{};onTouched=()=>{};isDisabled=o(()=>this.disabled()||this.formDisabled());hasError=o(()=>this.invalid()||!!this.errorText());constructor(){s(()=>{let e=this.isDisabled(),t=this.hasError();for(let n of this.options())n.setGroupState(e,t)})}ngOnInit(){if(!this.ariaLabel().trim())throw Error(`[${this.componentName}] ariaLabel is required and cannot be blank.`);if(!this.name().trim())throw Error(`[${this.componentName}] name cannot be blank.`)}onIonChange(e){if(this.isDisabled())return;let t=normalizeRadioValue(e.detail.value);this.value.set(t),this.onChange(t)}onGroupBlur(){this.onTouched()}writeValue(e){this.value.set(normalizeRadioValue(e))}registerOnChange(e){this.onChange=e}registerOnTouched(e){this.onTouched=e}setDisabledState(e){this.formDisabled.set(e)}get hasDisabledState(){return this.isDisabled()}get hasErrorState(){return this.hasError()}static ctorParameters=()=>[];static propDecorators={ariaLabel:[{type:a,args:[{isSignal:!0,alias:`ariaLabel`,required:!0,transform:void 0}]}],disabled:[{type:a,args:[{isSignal:!0,alias:`disabled`,required:!1,transform:void 0}]}],invalid:[{type:a,args:[{isSignal:!0,alias:`invalid`,required:!1,transform:void 0}]}],errorText:[{type:a,args:[{isSignal:!0,alias:`errorText`,required:!1,transform:void 0}]}],value:[{type:a,args:[{isSignal:!0,alias:`value`,required:!1}]},{type:f,args:[`valueChange`]}],hasDisabledState:[{type:u,args:[`class.disabled`]}],hasErrorState:[{type:u,args:[`class.error`]}]}},h=t([d()],h)})))()}export{m as i,init_radio_group_base as n,init_vite_plugin_angular_raw_L2hvbWUvcnVubmVyL3dvcmsvdWkta2l0L3VpLWtpdC9wcm9qZWN0cy91aS1raXQvc3JjL2xpYi9jb21wb25lbnRzL3JhZGlvLWdyb3VwL3JhZGlvLWdyb3VwLmh0bWw as r,h as t};