import initialState from "./initialState";

export default function globalTipReducer(state = initialState, action) {
    switch (action.type) {
        case "globalTipAdd":
            return { ...state, count: state.count + 1 };
        default:
            return state;
    }
}
