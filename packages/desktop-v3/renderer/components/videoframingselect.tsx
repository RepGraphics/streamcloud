import {normalizeVideoFraming} from '../../shared/streampreferences'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'

export default function VideoFramingSelect({id}: {id?: string}) {
    const {preferences, ready, savePreferences} = useStreamPreferences()
    return <select id={id} className="v3-field" value={preferences.videoFraming} disabled={!ready} onChange={event => {
        const videoFraming = normalizeVideoFraming(event.target.value)
        void savePreferences(previous => ({...previous, videoFraming}))
    }}>
        <option value="fit">Fit entire picture</option>
        <option value="fill">Fill landscape (crops edges)</option>
    </select>
}
