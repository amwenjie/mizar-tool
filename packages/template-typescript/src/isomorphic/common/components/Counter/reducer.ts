import initialState from "./initialState";

export default function counterReducer(state = initialState, action) {
    switch (action.type) {
        case "counterAdd":
            return { ...state, count: state.count + 1 };
        case "counterMinus":
            return { ...state, count: state.count - 1 };
        default:
            return state;
    }
}
