import {useEffect,useState,type RefObject} from 'react'
import {ChevronLeft,ChevronRight} from 'lucide-react'

export default function RailControls({rail,count}:{rail:RefObject<HTMLUListElement|null>;count:number}) {
    const [previous, setPrevious] = useState(false)
    const [next, setNext] = useState(false)
    useEffect(() => {
        const list = rail.current
        if (!list) return
        const update = () => {
            setPrevious(list.scrollLeft > 1)
            setNext(list.scrollLeft + list.clientWidth < list.scrollWidth - 1)
        }
        const observer = new ResizeObserver(update)
        observer.observe(list)
        list.addEventListener('scroll', update)
        update()
        return () => {
            observer.disconnect()
            list.removeEventListener('scroll', update)
        }
    }, [rail,count])
    const move = (direction: number) => {
        const list = rail.current
        if (list) list.scrollBy({left: direction * list.clientWidth * .8})
    }
    if (!previous && !next) return null
    return <>
        <button type="button" className="v3-button v3-button-secondary v3-icon-button" aria-label="Previous games" disabled={!previous} onClick={() => move(-1)}><ChevronLeft size={18}/></button>
        <button type="button" className="v3-button v3-button-secondary v3-icon-button" aria-label="Next games" disabled={!next} onClick={() => move(1)}><ChevronRight size={18}/></button>
    </>
}
