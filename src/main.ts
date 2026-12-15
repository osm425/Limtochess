import { createRandom } from './core/random'

const form = document.querySelector<HTMLFormElement>('#sample')!
const input = form.querySelector<HTMLInputElement>('input')!
const result = document.querySelector<HTMLOutputElement>('#result')!

function showSample(): void {
  const random = createRandom(input.valueAsNumber)
  const samples = Array.from({ length: 6 }, () => {
    const cell = document.createElement('span')
    cell.textContent = String(Math.floor(random() * 100)).padStart(2, '0')
    return cell
  })
  result.replaceChildren(...samples)
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  showSample()
})
showSample()
