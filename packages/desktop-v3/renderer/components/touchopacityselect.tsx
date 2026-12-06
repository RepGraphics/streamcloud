import {useStreamPreferences} from '../contexts/StreamPreferencesContext'
import {normalizeTouchOverlayOpacity, touchOverlayOpacities} from '../../shared/streampreferences'

export default function TouchOpacitySelect({id}: {id?: string}) {
    const {preferences, ready, savePreferences} = useStreamPreferences()
    return <select id={id} className="v3-field" value={preferences.touchOverlayOpacity} disabled={!ready} onChange={event => {
        const touchOverlayOpacity = normalizeTouchOverlayOpacity(Number(event.target.value))
        void savePreferences(previous => ({...previous, touchOverlayOpacity}))
    }}>
        {touchOverlayOpacities.map(opacity => <option key={opacity} value={opacity}>{opacity}%</option>)}
    </select>
}
