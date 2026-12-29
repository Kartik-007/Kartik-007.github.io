import { stage } from './stage.js'
import { makeBiz } from '../src/biz.js'
import { CAMPUS } from '../src/uiuc.js'
// The campus's search tree hangs right above his desk. tree=1 leaves it up; without it, it is put away as the film should do while this scene is on.
const alone = async (o) => { const it = await makeBiz(o), up = it.update; it.update = (...a) => { up(...a); const campus = it.group.parent.children.find((c) => c !== it.group && c.children.length > 15 && c.position.x === CAMPUS.x), tree = campus?.children.find((c) => c.material?.map && c.geometry.parameters.width === 3.2); if (tree && a[2].on) tree.visible = false }; return it }
export const demo = (env) => stage(env.params.tree ? makeBiz : alone, { from: 2.5, on: [27.5, 37.2], at: [CAMPUS.x, 0, CAMPUS.z], campus: true })(env)
