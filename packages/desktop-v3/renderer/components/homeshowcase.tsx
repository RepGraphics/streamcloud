import {useState} from 'react'
import {ChevronLeft,ChevronRight,Cloud,Play,Star} from 'lucide-react'
import type {CloudTitle} from '../utils/cloudlibrary'
import GameArt from './gameart'

type Props={
    games:CloudTitle[]
    additions:boolean
    revision:number
    favorites:string[]
    onFavorite:(id:string)=>void
    onPlay:(game:CloudTitle)=>void
    onDetails:(id:string)=>void
    onAll:()=>void
}

export default function HomeShowcase({games,additions,revision,favorites,onFavorite,onPlay,onDetails,onAll}:Props) {
    const [selection,setSelection]=useState('')
    if (!games.length) return null
    const index=Math.max(0,games.findIndex(game=>game.id===selection))
    const game=games[index]
    const favorite=favorites.includes(game.id)
    const label=additions?'Recently added to Game Pass':'Featured on Cloud Gaming'
    const offset=(by:number)=>games[(index+by+games.length)%games.length]
    const previews=games.length>2?[offset(1),offset(2)]:[]
    return <section className="v3-showcase" aria-label={label} aria-roledescription="carousel">
        <header>
            <h2>{label}</h2>
            <div className="v3-actions">
                {additions && <button type="button" className="v3-text-button" onClick={onAll}>See all</button>}
                {games.length>1 && <>
                    <small>{index+1} / {games.length}</small>
                    <button type="button" className="v3-button v3-button-secondary v3-icon-button" aria-label="Previous featured game" onClick={()=>setSelection(offset(-1).id)}><ChevronLeft size={18}/></button>
                    <button type="button" className="v3-button v3-button-secondary v3-icon-button" aria-label="Next featured game" onClick={()=>setSelection(offset(1).id)}><ChevronRight size={18}/></button>
                </>}
            </div>
        </header>
        <div className="v3-showcase-tiles">
            <article className="v3-library-feature">
                <GameArt key={game.id} sources={[game.hero,game.tile,game.cover]} lazy={false} revision={revision}/>
                <div className="v3-library-feature-body">
                    <span className="v3-showcase-platform"><Cloud size={16}/> Cloud Gaming</span>
                    <h3 aria-live="polite" aria-atomic="true">{game.name}</h3>
                    {!!game.genres?.length && <p>{game.genres.slice(0,2).join(' · ')}</p>}
                    <div className="v3-actions">
                        <button type="button" className="v3-button v3-button-primary" onClick={()=>onPlay(game)}><Play size={17}/> Play</button>
                        <button type="button" className="v3-button v3-button-secondary" onClick={()=>onDetails(game.id)}>Game details</button>
                        <button type="button" className="v3-button v3-button-secondary v3-icon-button" aria-label={'Favourite '+game.name} aria-pressed={favorite}
                            onClick={()=>onFavorite(game.id)}><Star size={17} fill={favorite?'currentColor':'none'}/></button>
                    </div>
                </div>
            </article>
            {previews.length>0 && <div className="v3-showcase-next">
                {previews.map((next,i)=><button type="button" key={i} aria-label={'Feature '+next.name} onClick={()=>setSelection(next.id)}>
                    <GameArt key={next.id} sources={[next.hero,next.tile,next.cover]} revision={revision}/>
                    <strong>{next.name}</strong>
                </button>)}
            </div>}
        </div>
    </section>
}
