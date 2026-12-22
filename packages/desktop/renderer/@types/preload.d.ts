import { Preload } from '../main/preload'

 
declare global {
    interface Window {
        StreamCloud: typeof Preload;
    }
}
 