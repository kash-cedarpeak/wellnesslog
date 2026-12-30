<script>
  import { onDestroy } from "svelte";
  import Camera from "@lucide/svelte/icons/camera";
  import Images from "@lucide/svelte/icons/images";
  import { lookupProduct, validCode, scanFoodImage } from "./foodScan.js";
  let { barcode, review, back, saved=[] }=$props();
  let input, camera;
  let code=$state(""), status=$state(""), error=$state("");
  const digits=$derived(code.replace(/[\s-]/g,""));
  const known=$derived(saved.find(f=>f.barcode===digits && digits));
  const request=new AbortController();
  onDestroy(()=>request.abort());

  async function scan(event){
    const file=event.target.files?.[0];
    if(!file) return;
    event.target.value="";
    error="";
    status=barcode?"Reading barcode…":"Reading Nutrition Facts on this device…";
    try{
      const result=await scanFoodImage(file,barcode,request.signal);
      if(request.signal.aborted) return;
      if(barcode) code=result;
      else if(Object.keys(result.nutrients).length) review({...result,origin:"Label scan"});
      else error="No amounts found. Crop the image to one Nutrition Facts panel and try again.";
    } catch {
      error=barcode?"Couldn’t read the barcode. Enter the digits below or try a closer photo.":"Couldn’t read that image. Use a clear JPG or PNG under 20 MB.";
    } finally {status=""}
  }
  async function lookup(){
    if (!validCode(digits)||status) return;
    if(known){review(known);return}
    error="";
    status="Looking up product…";
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    const stop=()=>controller.abort();
    request.signal.addEventListener("abort",stop,{once:true});
    try{
      const result=await lookupProduct(digits,controller.signal);
      if(!request.signal.aborted)review({...result,barcode:digits,origin:"Open Food Facts"});
    }catch(e){
      error=e.message?.includes("found") || e.message?.startsWith("No matching") ? e.message :
        "Lookup unavailable. Try a photo of the label or enter the amounts.";
    }finally{
      clearTimeout(timer);
      request.signal.removeEventListener("abort",stop);
      status="";
    }
  }
</script>
<div class="reader">
  <p>{barcode?"Center the barcode in a close, horizontal photo.":"Fill the frame with one Nutrition Facts panel, including serving size."}</p>
  <div class="buttons">
    <button class="green" disabled={!!status} onclick={()=>camera.click()}><Camera size={18}/>Take photo</button>
    <button class="outline" disabled={!!status} onclick={()=>input.click()}><Images size={18}/>Choose image</button>
  </div>
  <input hidden type="file" aria-label="Take package photo" accept="image/*" capture="environment" bind:this={camera} onchange={scan}/>
  <input hidden type="file" aria-label="Package image" accept="image/*" bind:this={input} onchange={scan}/>
  <small>Photos stay on this device. Review all amounts before saving.</small>
  {#if barcode}
    <label>Barcode number<input type="text" inputmode="numeric" maxlength="20" placeholder="Or type the digits" bind:value={code} disabled={!!status} oninput={()=>error=""}/></label>
    {#if digits && !validCode(digits)}<small>Check the digits, including leading zeros.</small>{/if}
    {#if known}<small>Saved in My Foods · {known.name}</small>
    {:else}<small>Look up sends only the barcode to <a href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">Open Food Facts</a>. Check the product and serving against the package.</small>{/if}
    <button class="bright" disabled={!validCode(digits)||!!status} onclick={lookup}>{known?"Use saved food":"Look up barcode"}</button>
  {/if}
  {#if status}<small role="status">{status}</small>{/if}
  {#if error}<small role="alert">{error}</small>{/if}
  <div class="buttons">
    <button onclick={back}>Back</button>
    <button disabled={!!status} onclick={()=>review({})}>Enter manually</button>
  </div>
</div>
<style>
  .reader {display:grid;gap:15px}
  .reader .buttons {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  input[hidden]{display:none}
  label{display:grid;gap:7px}
  a{color:inherit}
  [role=alert]{color:var(--orange)}
</style>
