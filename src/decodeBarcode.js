import BinaryBitmap from "@zxing/library/esm/core/BinaryBitmap";
import RGBLuminanceSource from "@zxing/library/esm/core/RGBLuminanceSource";
import HybridBinarizer from "@zxing/library/esm/core/common/HybridBinarizer";
import MultiFormatUPCEANReader from "@zxing/library/esm/core/oned/MultiFormatUPCEANReader";
import DecodeHintType from "@zxing/library/esm/core/DecodeHintType";
import BarcodeFormat from "@zxing/library/esm/core/BarcodeFormat";

// Decode UPC-A and EAN photos locally, including on browsers without BarcodeDetector.
export function decodeBarcode(canvas) {
  const hints=new Map([[DecodeHintType.POSSIBLE_FORMATS,[BarcodeFormat.UPC_A,BarcodeFormat.EAN_13,BarcodeFormat.EAN_8]]]);
  const reader=new MultiFormatUPCEANReader(hints);
  const {width,height}=canvas;
  const pixels=canvas.getContext("2d").getImageData(0,0,width,height).data;
  const luminance=new Uint8ClampedArray(width*height);
  for(let i=0;i<luminance.length;i++){
    const j=4*i;
    luminance[i]=(pixels[j]+2*pixels[j+1]+pixels[j+2])>>>2;
  }
  const source=new RGBLuminanceSource(luminance,width,height);
  return reader.decode(new BinaryBitmap(new HybridBinarizer(source)),hints).getText();
}
